import {
  DAILY_PICKS_FALLBACK_EN_WORKS,
  DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
  DAILY_PICKS_FALLBACK_TH_WORKS,
} from '../data/dailyPicksFallback'
import type {
  DailyPicksResponse,
  OpenAlexResponse,
  OpenAlexWork,
  ScimagoDataset,
  ScimagoJournal,
  TciJournal,
} from '../types/paper'
import {
  buildEnDailyPicksQueryParams,
  buildThBackfillDailyPicksQueryParams,
  buildThJournalDailyPicksQueryParams,
  extractYearFromDateISO,
  formatThaiDateFromISO,
  getBangkokDateISO,
  isEligibleDailyWork,
  selectDailyCuratedPicks,
} from '../utils/dailyRanking'
import { isLocalhostHostname } from '../utils/url'
import { APP_BUILD_ID } from '../utils/version'
import { getCachedValue, setCachedValue } from './cache'
import { OPENALEX_DIRECT_ENDPOINT, OpenAlexError } from './openalex'

export const DAILY_PICKS_ENDPOINT = '/api/daily-picks'
export const DAILY_PICKS_CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours (live data)
export const DAILY_PICKS_FALLBACK_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes (fallback data)
const THAI_BACKFILL_THRESHOLD = 10
const LOCAL_SEQUENTIAL_GAP_MS = 250

export interface FetchDailyPicksOptions {
  scimagoDataset: ScimagoDataset | null
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  signal?: AbortSignal
  bypassCache?: boolean
  now?: Date
  buildId?: string
  /** Optional hostname override for deterministic unit testing (defaults to window.location.hostname) */
  hostname?: string
  /** Optional sleep override for fast deterministic unit testing */
  sleepImpl?: (ms: number) => Promise<void>
}

export interface FetchDailyPicksResult {
  data: DailyPicksResponse
  fromCache: boolean
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}

function shouldFallbackToDirectOpenAlex(response: Response): boolean {
  if (response.status === 404) {
    return true
  }
  const contentType = response.headers?.get?.('content-type')?.toLowerCase() ?? ''
  if (response.ok && contentType.includes('text/html')) {
    return true
  }
  return false
}

function isValidDailyPicksResponse(payload: unknown): payload is DailyPicksResponse {
  if (!payload || typeof payload !== 'object') {
    return false
  }
  const candidate = payload as Partial<DailyPicksResponse>
  return (
    typeof candidate.dateISO === 'string' &&
    typeof candidate.dateTH === 'string' &&
    Array.isArray(candidate.enPapers) &&
    Array.isArray(candidate.thPapers)
  )
}

function buildDirectOpenAlexUrl(params: URLSearchParams): string {
  const directParams = new URLSearchParams(params)
  const mailto = (import.meta.env.VITE_OPENALEX_MAILTO ?? '').trim()
  if (mailto) {
    directParams.set('mailto', mailto)
  }
  return `${OPENALEX_DIRECT_ENDPOINT}?${directParams.toString()}`
}

async function fetchDirectPool(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<OpenAlexWork[]> {
  let response: Response
  try {
    response = await fetch(buildDirectOpenAlexUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    throw new OpenAlexError(
      'ไม่สามารถเชื่อมต่อฐานข้อมูล OpenAlex ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
      null,
    )
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new OpenAlexError(
        'ขณะนี้มีการเรียกข้อมูลจาก OpenAlex เป็นจำนวนมาก (HTTP 429) กรุณารอสักครู่แล้วกดลองใหม่อีกครั้ง',
        429,
      )
    }
    throw new OpenAlexError(
      `เกิดข้อผิดพลาดระหว่างโหลดรายการแนะนำวันนี้ (รหัสสถานะ ${response.status})`,
      response.status,
    )
  }

  const data = (await response.json()) as OpenAlexResponse
  return Array.isArray(data?.results) ? data.results : []
}

/**
 * Localhost-only fallback for `vite preview` (without Cloudflare Wrangler).
 * Fetches EN, TH journal, and optional TH backfill strictly sequentially (never Promise.all)
 * using the same compact <= 2 OR query builders, and degrades cleanly to the verified
 * real-paper fallback pool if live OpenAlex rate-limits the local IP.
 */
async function fetchDailyPicksLocalhostFallback(
  dateISO: string,
  options: FetchDailyPicksOptions,
): Promise<DailyPicksResponse> {
  const sleepImpl = options.sleepImpl ?? defaultSleep
  const currentYear = extractYearFromDateISO(dateISO)
  const enParams = buildEnDailyPicksQueryParams(currentYear, options.scimagoDataset)
  const thJournalParams = buildThJournalDailyPicksQueryParams(currentYear)

  let enWorks: OpenAlexWork[] = []
  let enLiveSucceeded = false
  try {
    enWorks = await fetchDirectPool(enParams, options.signal)
    enLiveSucceeded = true
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    enLiveSucceeded = false
  }

  await sleepImpl(LOCAL_SEQUENTIAL_GAP_MS)

  let thJournalWorks: OpenAlexWork[] = []
  let thJournalSucceeded = false
  try {
    thJournalWorks = await fetchDirectPool(thJournalParams, options.signal)
    thJournalSucceeded = true
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    thJournalSucceeded = false
  }

  const eligibleThJournalCount = thJournalWorks.filter(isEligibleDailyWork).length
  let thBackfillWorks: OpenAlexWork[] = []

  if (thJournalSucceeded && eligibleThJournalCount < THAI_BACKFILL_THRESHOLD) {
    await sleepImpl(LOCAL_SEQUENTIAL_GAP_MS)
    const thBackfillParams = buildThBackfillDailyPicksQueryParams(currentYear)
    try {
      thBackfillWorks = await fetchDirectPool(thBackfillParams, options.signal)
    } catch (err) {
      if (isAbortError(err)) {
        throw err
      }
      thBackfillWorks = []
    }
  }

  let enUsedFallback = false
  let enPapers = enLiveSucceeded
    ? selectDailyCuratedPicks(enWorks, {
        dateISO,
        pool: 'en',
        count: 5,
        scimagoIndex: options.scimagoIndex,
        tciIndex: options.tciIndex,
      })
    : []

  if (enPapers.length === 0) {
    enUsedFallback = true
    enPapers = selectDailyCuratedPicks(DAILY_PICKS_FALLBACK_EN_WORKS, {
      dateISO,
      pool: 'en',
      count: 5,
      scimagoIndex: options.scimagoIndex,
      tciIndex: options.tciIndex,
    })
  }

  let thUsedFallback = false
  let thPapers = thJournalSucceeded
    ? selectDailyCuratedPicks(thJournalWorks, {
        dateISO,
        pool: 'th',
        count: 5,
        scimagoIndex: options.scimagoIndex,
        tciIndex: options.tciIndex,
        backfillWorks: thBackfillWorks,
      })
    : []

  if (thPapers.length === 0) {
    thUsedFallback = true
    thPapers = selectDailyCuratedPicks(DAILY_PICKS_FALLBACK_TH_WORKS, {
      dateISO,
      pool: 'th',
      count: 5,
      scimagoIndex: options.scimagoIndex,
      tciIndex: options.tciIndex,
      backfillWorks: DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
    })
  } else if (thPapers.length < 5) {
    thUsedFallback = true
    thPapers = selectDailyCuratedPicks(
      [...thJournalWorks, ...DAILY_PICKS_FALLBACK_TH_WORKS],
      {
        dateISO,
        pool: 'th',
        count: 5,
        scimagoIndex: options.scimagoIndex,
        tciIndex: options.tciIndex,
        backfillWorks: [...thBackfillWorks, ...DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS],
      },
    )
  }

  return {
    dateISO,
    dateTH: formatThaiDateFromISO(dateISO),
    enPapers,
    thPapers,
    source: enUsedFallback || thUsedFallback ? 'fallback' : 'live',
  }
}

export async function fetchDailyPicks(
  options: FetchDailyPicksOptions,
): Promise<FetchDailyPicksResult> {
  const now = options.now ?? new Date()
  const buildId = options.buildId ?? APP_BUILD_ID
  const dateISO = getBangkokDateISO(now)
  const cacheKey = `daily-picks:${dateISO}`
  const allowLocalFallback = isLocalhostHostname(options.hostname)

  if (!options.bypassCache) {
    const cached = getCachedValue<DailyPicksResponse>(cacheKey, now.getTime(), buildId)
    if (cached && isValidDailyPicksResponse(cached)) {
      return { data: cached, fromCache: true }
    }
  }

  let apiResponse: Response | null = null
  try {
    apiResponse = await fetch(DAILY_PICKS_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options.signal,
    })
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    if (!allowLocalFallback) {
      throw new OpenAlexError(
        'ไม่สามารถเชื่อมต่อบริการรายการแนะนำวันนี้ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
        null,
      )
    }
    apiResponse = null
  }

  if (apiResponse && !shouldFallbackToDirectOpenAlex(apiResponse)) {
    if (!apiResponse.ok) {
      if (apiResponse.status === 429) {
        let isDailyBudget = false
        try {
          const body = (await apiResponse.json()) as { reason?: string }
          isDailyBudget = body?.reason === 'daily_budget'
        } catch {
          // Ignore malformed error body
        }
        throw new OpenAlexError(
          isDailyBudget
            ? 'โควต้าฟรีประจำวันของเครือข่ายนี้บน OpenAlex เต็มชั่วคราว (HTTP 429) กรุณาลองใหม่ภายหลัง'
            : 'ขณะนี้มีการเรียกข้อมูลเป็นจำนวนมาก (HTTP 429) กรุณารอสักครู่แล้วกดลองใหม่อีกครั้ง',
          429,
        )
      }
      throw new OpenAlexError(
        `ไม่สามารถโหลดรายการแนะนำวันนี้ได้ (รหัสสถานะ ${apiResponse.status}) กรุณาลองใหม่อีกครั้ง`,
        apiResponse.status,
      )
    }

    const payload = (await apiResponse.json()) as unknown
    if (!isValidDailyPicksResponse(payload)) {
      throw new OpenAlexError(
        'รูปแบบข้อมูลรายการแนะนำวันนี้ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
        null,
      )
    }

    const ttlMs =
      payload.source === 'fallback'
        ? DAILY_PICKS_FALLBACK_CACHE_TTL_MS
        : DAILY_PICKS_CLIENT_CACHE_TTL_MS

    setCachedValue(cacheKey, payload, ttlMs, now.getTime(), buildId)
    return { data: payload, fromCache: false }
  }

  // Strictly block silent unauthenticated browser fallback to api.openalex.org on non-localhost hostnames
  if (!allowLocalFallback) {
    const status = apiResponse?.status === 404 ? 404 : 502
    throw new OpenAlexError(
      `ไม่สามารถโหลดรายการแนะนำวันนี้ได้ (รหัสสถานะ ${status}) กรุณาลองใหม่อีกครั้ง`,
      status,
    )
  }

  // Localhost-only fallback (`vite preview` / local dev without Wrangler)
  const fallbackData = await fetchDailyPicksLocalhostFallback(dateISO, options)
  const ttlMs =
    fallbackData.source === 'fallback'
      ? DAILY_PICKS_FALLBACK_CACHE_TTL_MS
      : DAILY_PICKS_CLIENT_CACHE_TTL_MS

  setCachedValue(cacheKey, fallbackData, ttlMs, now.getTime(), buildId)
  return { data: fallbackData, fromCache: false }
}
