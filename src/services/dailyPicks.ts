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
import { APP_BUILD_ID } from '../utils/version'
import { getCachedValue, setCachedValue } from './cache'
import { OPENALEX_DIRECT_ENDPOINT, OpenAlexError } from './openalex'

export const DAILY_PICKS_ENDPOINT = '/api/daily-picks'
export const DAILY_PICKS_CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours (keyed by APP_BUILD_ID + Bangkok date)
const THAI_BACKFILL_THRESHOLD = 10

export interface FetchDailyPicksOptions {
  scimagoDataset: ScimagoDataset | null
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  signal?: AbortSignal
  bypassCache?: boolean
  now?: Date
  buildId?: string
}

export interface FetchDailyPicksResult {
  data: DailyPicksResponse
  fromCache: boolean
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

async function fetchDailyPicksDirectFallback(
  dateISO: string,
  options: FetchDailyPicksOptions,
): Promise<DailyPicksResponse> {
  const currentYear = extractYearFromDateISO(dateISO)
  const enParams = buildEnDailyPicksQueryParams(currentYear, options.scimagoDataset)
  const thJournalParams = buildThJournalDailyPicksQueryParams(currentYear)

  const [enWorks, thJournalWorks] = await Promise.all([
    fetchDirectPool(enParams, options.signal),
    fetchDirectPool(thJournalParams, options.signal),
  ])

  const eligibleThJournalCount = thJournalWorks.filter(isEligibleDailyWork).length
  let thBackfillWorks: OpenAlexWork[] = []

  if (eligibleThJournalCount < THAI_BACKFILL_THRESHOLD) {
    const thBackfillParams = buildThBackfillDailyPicksQueryParams(currentYear)
    try {
      thBackfillWorks = await fetchDirectPool(thBackfillParams, options.signal)
    } catch (err) {
      if (isAbortError(err)) {
        throw err
      }
      if (eligibleThJournalCount === 0) {
        throw err
      }
    }
  }

  const enPapers = selectDailyCuratedPicks(enWorks, {
    dateISO,
    pool: 'en',
    count: 5,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
  })

  const thPapers = selectDailyCuratedPicks(thJournalWorks, {
    dateISO,
    pool: 'th',
    count: 5,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
    backfillWorks: thBackfillWorks,
  })

  return {
    dateISO,
    dateTH: formatThaiDateFromISO(dateISO),
    enPapers,
    thPapers,
  }
}

export async function fetchDailyPicks(
  options: FetchDailyPicksOptions,
): Promise<FetchDailyPicksResult> {
  const now = options.now ?? new Date()
  const buildId = options.buildId ?? APP_BUILD_ID
  const dateISO = getBangkokDateISO(now)
  const cacheKey = `daily-picks:${dateISO}`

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

    setCachedValue(
      cacheKey,
      payload,
      DAILY_PICKS_CLIENT_CACHE_TTL_MS,
      now.getTime(),
      buildId,
    )
    return { data: payload, fromCache: false }
  }

  // Fallback for local `vite preview` / non-Wrangler environments where /api/daily-picks returns 404 or text/html
  const fallbackData = await fetchDailyPicksDirectFallback(dateISO, options)
  setCachedValue(
    cacheKey,
    fallbackData,
    DAILY_PICKS_CLIENT_CACHE_TTL_MS,
    now.getTime(),
    buildId,
  )
  return { data: fallbackData, fromCache: false }
}
