import {
  DAILY_PICKS_FALLBACK_EN_WORKS,
  DAILY_PICKS_FALLBACK_TH_OTHER_WORKS,
} from '../data/dailyPicksFallback'
import { THAIJO_DAILY_POOL } from '../data/thaijoDailyPool'
import type {
  DailyPicksResponse,
  DailyPicksSource,
  OpenAlexResponse,
  OpenAlexWork,
  ScimagoDataset,
  ScimagoJournal,
  TciJournal,
} from '../types/paper'
import {
  buildEnDailyPicksQueryParams,
  buildThOtherForensicDailyPicksQueryParams,
  buildThThaijoDailyPicksQueryParams,
  extractYearFromDateISO,
  formatThaiDateFromISO,
  getBangkokDateISO,
  rankDailyCandidates,
  selectDailyCuratedPicks,
  selectThaiDailyPicks,
} from '../utils/dailyRanking'
import { isLocalhostHostname } from '../utils/url'
import { APP_BUILD_ID } from '../utils/version'
import { getCachedValue, setCachedValue } from './cache'
import { OPENALEX_DIRECT_ENDPOINT, OpenAlexError } from './openalex'

export type { DailyPicksSource }

export const DAILY_PICKS_STATIC_ENDPOINT = '/data/daily_picks.json'
export const DAILY_PICKS_ENDPOINT = '/api/daily-picks'
export const DAILY_PICKS_CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours (static / live data)
export const DAILY_PICKS_FALLBACK_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes (fallback data)
const LOCAL_SEQUENTIAL_GAP_MS = 250

export interface FetchDailyPicksOptions {
  scimagoDataset: ScimagoDataset | null
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  signal?: AbortSignal
  /** Bypass session cache & static CDN snapshot and call /api/daily-picks directly */
  forceRefresh?: boolean
  /** Legacy alias for forceRefresh */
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

function buildStaticDailyPicksUrl(buildId: string, todayBangkokISO: string): string {
  return `${DAILY_PICKS_STATIC_ENDPOINT}?v=${encodeURIComponent(buildId)}&d=${todayBangkokISO}`
}

async function tryFetchStaticDailyPicks(
  staticUrl: string,
  signal?: AbortSignal,
): Promise<DailyPicksResponse | null> {
  let response: Response
  try {
    response = await fetch(staticUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
      signal,
    })
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    return null
  }

  if (!response.ok) {
    return null
  }

  const contentType = response.headers?.get?.('content-type')?.toLowerCase() ?? ''
  if (contentType.includes('text/html')) {
    return null
  }

  try {
    const payload = (await response.json()) as unknown
    if (!isValidDailyPicksResponse(payload)) {
      return null
    }
    if (payload.enPapers.length === 0 || payload.thPapers.length === 0) {
      return null
    }
    return {
      ...payload,
      source: payload.source ?? 'static',
    }
  } catch {
    return null
  }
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
 * Fetches EN, TH ThaiJO ISSN, and TH Other Forensic pools strictly sequentially
 * (never Promise.all) using 0-boolean-operator queries, and composes the exact
 * 3 Thai-Language (ThaiJO) + 2 Other Thai Forensic picks.
 */
async function fetchDailyPicksLocalhostFallback(
  dateISO: string,
  options: FetchDailyPicksOptions,
): Promise<DailyPicksResponse> {
  const sleepImpl = options.sleepImpl ?? defaultSleep
  const currentYear = extractYearFromDateISO(dateISO)
  const enParams = buildEnDailyPicksQueryParams(currentYear, options.scimagoDataset)
  const thThaijoParams = buildThThaijoDailyPicksQueryParams()
  const thOtherParams = buildThOtherForensicDailyPicksQueryParams()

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

  let thThaijoLiveWorks: OpenAlexWork[] = []
  let thThaijoLiveSucceeded = false
  try {
    thThaijoLiveWorks = await fetchDirectPool(thThaijoParams, options.signal)
    thThaijoLiveSucceeded = true
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    thThaijoLiveSucceeded = false
  }

  await sleepImpl(LOCAL_SEQUENTIAL_GAP_MS)

  let thOtherLiveWorks: OpenAlexWork[] = []
  let thOtherLiveSucceeded = false
  try {
    thOtherLiveWorks = await fetchDirectPool(thOtherParams, options.signal)
    thOtherLiveSucceeded = true
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    thOtherLiveSucceeded = false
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

  const liveOtherRelevantCount = thOtherLiveSucceeded
    ? rankDailyCandidates(thOtherLiveWorks, {
        pool: 'th',
        currentYear,
        scimagoIndex: options.scimagoIndex,
        tciIndex: options.tciIndex,
        langBucket: 'th-other',
      }).length
    : 0

  const thUsedFallback =
    !thThaijoLiveSucceeded || !thOtherLiveSucceeded || liveOtherRelevantCount < 2

  const thPapers = selectThaiDailyPicks({
    dateISO,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
    thaijoLiveWorks: thThaijoLiveSucceeded ? thThaijoLiveWorks : [],
    thaijoCuratedPool: THAIJO_DAILY_POOL,
    otherThaiLiveWorks: thOtherLiveSucceeded ? thOtherLiveWorks : [],
    otherThaiFallbackPool: DAILY_PICKS_FALLBACK_TH_OTHER_WORKS,
  })

  return {
    dateISO,
    dateTH: formatThaiDateFromISO(dateISO),
    enPapers,
    thPapers,
    source: enUsedFallback || thUsedFallback ? 'fallback' : 'live',
  }
}

async function fetchDailyPicksFromApiOrLocalhost(
  dateISO: string,
  options: FetchDailyPicksOptions,
  allowLocalFallback: boolean,
): Promise<DailyPicksResponse> {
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

    return payload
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
  return fetchDailyPicksLocalhostFallback(dateISO, options)
}

export async function fetchDailyPicks(
  options: FetchDailyPicksOptions,
): Promise<FetchDailyPicksResult> {
  const now = options.now ?? new Date()
  const buildId = options.buildId ?? APP_BUILD_ID
  const dateISO = getBangkokDateISO(now)
  const cacheKey = `daily-picks:${dateISO}`
  const allowLocalFallback = isLocalhostHostname(options.hostname)
  const forceRefresh = Boolean(options.forceRefresh || options.bypassCache)

  // 1. Fast path: build-and-date-scoped sessionStorage cache
  if (!forceRefresh) {
    const cached = getCachedValue<DailyPicksResponse>(cacheKey, now.getTime(), buildId)
    if (cached && isValidDailyPicksResponse(cached)) {
      return { data: cached, fromCache: true }
    }
  }

  // 2. Fast path: instant CDN static snapshot (/data/daily_picks.json)
  let staticSnapshot: DailyPicksResponse | null = null
  if (!forceRefresh) {
    const staticUrl = buildStaticDailyPicksUrl(buildId, dateISO)
    staticSnapshot = await tryFetchStaticDailyPicks(staticUrl, options.signal)
    if (
      staticSnapshot &&
      staticSnapshot.dateISO === dateISO &&
      staticSnapshot.source !== 'fallback'
    ) {
      setCachedValue(
        cacheKey,
        staticSnapshot,
        DAILY_PICKS_CLIENT_CACHE_TTL_MS,
        now.getTime(),
        buildId,
      )
      return { data: staticSnapshot, fromCache: false }
    }
  }

  // 3. Automatic live fallback via /api/daily-picks (or explicit forceRefresh)
  try {
    const livePayload = await fetchDailyPicksFromApiOrLocalhost(
      dateISO,
      options,
      allowLocalFallback,
    )
    const ttlMs =
      livePayload.source === 'fallback'
        ? DAILY_PICKS_FALLBACK_CACHE_TTL_MS
        : DAILY_PICKS_CLIENT_CACHE_TTL_MS

    setCachedValue(cacheKey, livePayload, ttlMs, now.getTime(), buildId)
    return { data: livePayload, fromCache: false }
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    // Graceful degradation: if a valid stale/fallback static snapshot was loaded, return it
    if (staticSnapshot) {
      setCachedValue(
        cacheKey,
        staticSnapshot,
        DAILY_PICKS_FALLBACK_CACHE_TTL_MS,
        now.getTime(),
        buildId,
      )
      return { data: staticSnapshot, fromCache: false }
    }
    throw err
  }
}

