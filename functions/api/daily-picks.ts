/**
 * Cloudflare Pages Function: /api/daily-picks
 *
 * Returns 5 curated English forensic papers + 5 curated Thai forensic papers
 * selected by the strictly non-random Interest Scoring Algorithm, rotating
 * deterministically each day in Asia/Bangkok time.
 *
 * Rate-limit & reliability invariants:
 * - Zero heavy boolean queries: EN is filter-only by the 32 core forensic journal issn_l
 *   values (0 boolean operators); TH journal & TH backfill use `forensic OR DNA OR toxicology`
 *   (2 OR operators, well under OpenAlex's 5-operator search-cluster cap).
 * - Strictly sequential upstream fetching (~250ms polite gap, NEVER Promise.all) with
 *   1 automatic retry (1000ms backoff) on transient HTTP 429 / 503.
 * - Live HTTP 200 responses are cached at the Cloudflare Edge for 24 hours
 *   (`Cache-Control: public, max-age=86400`, `source: 'live'`).
 * - If live OpenAlex still fails on either or both sides, serves deterministic
 *   `selectDailyCuratedPicks()` over the live-verified fallback pool with `source: 'fallback'`
 *   and 5-minute TTL (`Cache-Control: public, max-age=300`) so students never hit a dead error card.
 * - GET-only (returns HTTP 405 for non-GET); reads `OPENALEX_API_KEY` and optional
 *   `OPENALEX_MAILTO` server-side only; cache keys and responses never contain secrets.
 */

import scimagoRaw from '../../public/data/scimago_forensic.json'
import tciRaw from '../../public/data/tci_journals.json'
import {
  DAILY_PICKS_FALLBACK_EN_WORKS,
  DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
  DAILY_PICKS_FALLBACK_TH_WORKS,
} from '../../src/data/dailyPicksFallback'
import type {
  DailyPicksResponse,
  DailyPicksSource,
  OpenAlexResponse,
  OpenAlexWork,
  ScimagoDataset,
  TciDataset,
} from '../../src/types/paper'
import {
  buildEnDailyPicksQueryParams,
  buildThBackfillDailyPicksQueryParams,
  buildThJournalDailyPicksQueryParams,
  extractYearFromDateISO,
  formatThaiDateFromISO,
  getBangkokDateISO,
  isEligibleDailyWork,
  selectDailyCuratedPicks,
} from '../../src/utils/dailyRanking'
import { buildScimagoIndex, buildTciIndex } from '../../src/utils/issn'
import type {
  EdgeCacheLike,
  OpenAlexProxyEnv,
  PagesFunctionContext,
} from './openalex'

const OPENALEX_UPSTREAM_WORKS_URL = 'https://api.openalex.org/works'
export const LIVE_CACHE_TTL_SECONDS = 86_400 // 24 hours
export const FALLBACK_CACHE_TTL_SECONDS = 300 // 5 minutes
export const CACHE_VERSION = 'dp-v2'
export const SEQUENTIAL_GAP_MS = 250
export const RETRY_BACKOFF_MS = 1000
export const DAILY_PICKS_USER_AGENT = 'ForensicPaperHub/1.0 (SUT Forensic Lab)'
const THAI_BACKFILL_THRESHOLD = 10
const TRANSIENT_RETRY_STATUSES = new Set([429, 503])

const SCIMAGO_DATASET = scimagoRaw as ScimagoDataset
const TCI_DATASET = tciRaw as TciDataset
const SCIMAGO_INDEX = buildScimagoIndex(SCIMAGO_DATASET)
const TCI_INDEX = buildTciIndex(TCI_DATASET)

/**
 * Builds a normalized secret-free Edge Cache key URL keyed strictly by Bangkok date and version.
 */
export function buildDailyPicksCacheKeyUrl(dateISO: string): string {
  const params = new URLSearchParams()
  params.set('_cv', CACHE_VERSION)
  params.set('date', dateISO)
  return `https://daily-picks.forensic-paper-hub.internal/api/daily-picks?${params.toString()}`
}

function buildUpstreamUrl(params: URLSearchParams, env: OpenAlexProxyEnv): string {
  const upstreamParams = new URLSearchParams(params)
  const mailto = env.OPENALEX_MAILTO?.trim()
  if (mailto) {
    upstreamParams.set('mailto', mailto)
  }
  const apiKey = env.OPENALEX_API_KEY?.trim()
  if (apiKey) {
    upstreamParams.set('api_key', apiKey)
  }
  return `${OPENALEX_UPSTREAM_WORKS_URL}?${upstreamParams.toString()}`
}

function scrubSecret(text: string, secret?: string): string {
  const trimmedSecret = secret?.trim()
  if (!trimmedSecret) {
    return text
  }
  return text.split(trimmedSecret).join('[REDACTED]')
}

function getDefaultEdgeCache(): EdgeCacheLike | null {
  const globalCaches = (globalThis as unknown as { caches?: { default?: EdgeCacheLike } }).caches
  return globalCaches?.default ?? null
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

class UpstreamOpenAlexError extends Error {
  readonly status: number
  readonly reason?: string
  readonly retryAfterHeader?: string | null

  constructor(
    message: string,
    status: number,
    reason?: string,
    retryAfterHeader?: string | null,
  ) {
    super(message)
    this.name = 'UpstreamOpenAlexError'
    this.status = status
    this.reason = reason
    this.retryAfterHeader = retryAfterHeader
  }
}

async function fetchOpenAlexPoolOnce(
  upstreamUrl: string,
  env: OpenAlexProxyEnv,
  fetchImpl: typeof fetch,
): Promise<OpenAlexWork[]> {
  let res: Response
  try {
    res = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': DAILY_PICKS_USER_AGENT,
      },
    })
  } catch {
    throw new UpstreamOpenAlexError('Unable to reach OpenAlex upstream API.', 502)
  }

  if (res.status !== 200) {
    let message =
      res.status === 429
        ? 'OpenAlex upstream rate limit exceeded.'
        : 'OpenAlex upstream error.'
    let reason: string | undefined

    try {
      const rawBody = (await res.json()) as Record<string, unknown>
      if (typeof rawBody.message === 'string' && rawBody.message.trim()) {
        message = scrubSecret(rawBody.message, env.OPENALEX_API_KEY)
      } else if (typeof rawBody.error === 'string' && rawBody.error.trim()) {
        message = scrubSecret(rawBody.error, env.OPENALEX_API_KEY)
      }
      if (typeof rawBody.reason === 'string') {
        reason = rawBody.reason
      }
    } catch {
      // Preserve generic sanitized message if upstream error body is non-JSON
    }

    throw new UpstreamOpenAlexError(
      scrubSecret(message, env.OPENALEX_API_KEY),
      res.status,
      reason,
      res.headers.get('Retry-After'),
    )
  }

  const payload = (await res.json()) as OpenAlexResponse
  return Array.isArray(payload?.results) ? payload.results : []
}

async function fetchOpenAlexPoolWithRetry(
  params: URLSearchParams,
  env: OpenAlexProxyEnv,
  fetchImpl: typeof fetch,
  sleepImpl: (ms: number) => Promise<void>,
  retryBackoffMs: number,
): Promise<OpenAlexWork[]> {
  const upstreamUrl = buildUpstreamUrl(params, env)

  try {
    return await fetchOpenAlexPoolOnce(upstreamUrl, env, fetchImpl)
  } catch (err) {
    if (err instanceof UpstreamOpenAlexError && TRANSIENT_RETRY_STATUSES.has(err.status)) {
      await sleepImpl(retryBackoffMs)
      return fetchOpenAlexPoolOnce(upstreamUrl, env, fetchImpl)
    }
    throw err
  }
}

export interface HandleDailyPicksOptions {
  fetchImpl?: typeof fetch
  edgeCache?: EdgeCacheLike | null
  now?: Date
  sleepImpl?: (ms: number) => Promise<void>
  sequentialGapMs?: number
  retryBackoffMs?: number
}

/**
 * Testable core handler for GET /api/daily-picks.
 */
export async function handleDailyPicks(
  context: PagesFunctionContext,
  options?: HandleDailyPicksOptions,
): Promise<Response> {
  const { request, env, waitUntil } = context
  const fetchImpl = options?.fetchImpl ?? fetch
  const sleepImpl = options?.sleepImpl ?? defaultSleep
  const sequentialGapMs = options?.sequentialGapMs ?? SEQUENTIAL_GAP_MS
  const retryBackoffMs = options?.retryBackoffMs ?? RETRY_BACKOFF_MS
  const edgeCache =
    options?.edgeCache !== undefined ? options.edgeCache : getDefaultEdgeCache()

  if (request.method !== 'GET') {
    return new Response(
      JSON.stringify({
        error: 'Method Not Allowed',
        message: 'Only GET requests are supported.',
      }),
      {
        status: 405,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Allow: 'GET',
          'Cache-Control': 'no-store',
        },
      },
    )
  }

  const dateISO = getBangkokDateISO(options?.now ?? new Date())
  const dateTH = formatThaiDateFromISO(dateISO)
  const currentYear = extractYearFromDateISO(dateISO)
  const cacheKeyUrl = buildDailyPicksCacheKeyUrl(dateISO)
  const cacheKeyRequest = new Request(cacheKeyUrl, { method: 'GET' })

  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKeyRequest)
      if (cached) {
        const hitHeaders = new Headers(cached.headers)
        hitHeaders.set('X-Cache', 'HIT')
        return new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers: hitHeaders,
        })
      }
    } catch {
      // Proceed to upstream if Edge Cache lookup fails
    }
  }

  const enParams = buildEnDailyPicksQueryParams(currentYear, SCIMAGO_DATASET)
  const thJournalParams = buildThJournalDailyPicksQueryParams(currentYear)

  // 1. Fetch EN pool sequentially first (filter-only, 0 boolean operators)
  let enWorks: OpenAlexWork[] = []
  let enLiveSucceeded = false
  try {
    enWorks = await fetchOpenAlexPoolWithRetry(
      enParams,
      env,
      fetchImpl,
      sleepImpl,
      retryBackoffMs,
    )
    enLiveSucceeded = true
  } catch {
    enLiveSucceeded = false
  }

  // Polite gap before TH journal pool request
  await sleepImpl(sequentialGapMs)

  // 2. Fetch TH journal pool sequentially (2 OR operators max)
  let thJournalWorks: OpenAlexWork[] = []
  let thJournalSucceeded = false
  try {
    thJournalWorks = await fetchOpenAlexPoolWithRetry(
      thJournalParams,
      env,
      fetchImpl,
      sleepImpl,
      retryBackoffMs,
    )
    thJournalSucceeded = true
  } catch {
    thJournalSucceeded = false
  }

  // 3. Optional TH backfill sequentially ONLY if TH journal succeeded and eligible count < 10
  let thBackfillWorks: OpenAlexWork[] = []
  const eligibleThJournalCount = thJournalWorks.filter(isEligibleDailyWork).length
  if (thJournalSucceeded && eligibleThJournalCount < THAI_BACKFILL_THRESHOLD) {
    await sleepImpl(sequentialGapMs)
    const thBackfillParams = buildThBackfillDailyPicksQueryParams(currentYear)
    try {
      thBackfillWorks = await fetchOpenAlexPoolWithRetry(
        thBackfillParams,
        env,
        fetchImpl,
        sleepImpl,
        retryBackoffMs,
      )
    } catch {
      // Keep any live TH journal candidates we already received; fallback fills any remaining gap below
      thBackfillWorks = []
    }
  }

  // Score & rotate live EN picks, or fall back cleanly to the live-verified EN fallback pool
  let enUsedFallback = false
  let enPapers = enLiveSucceeded
    ? selectDailyCuratedPicks(enWorks, {
        dateISO,
        pool: 'en',
        count: 5,
        scimagoIndex: SCIMAGO_INDEX,
        tciIndex: TCI_INDEX,
      })
    : []

  if (enPapers.length === 0) {
    enUsedFallback = true
    enPapers = selectDailyCuratedPicks(DAILY_PICKS_FALLBACK_EN_WORKS, {
      dateISO,
      pool: 'en',
      count: 5,
      scimagoIndex: SCIMAGO_INDEX,
      tciIndex: TCI_INDEX,
    })
  }

  // Score & rotate live TH picks, or fall back cleanly to the live-verified TH fallback pool
  let thUsedFallback = false
  let thPapers = thJournalSucceeded
    ? selectDailyCuratedPicks(thJournalWorks, {
        dateISO,
        pool: 'th',
        count: 5,
        scimagoIndex: SCIMAGO_INDEX,
        tciIndex: TCI_INDEX,
        backfillWorks: thBackfillWorks,
      })
    : []

  if (thPapers.length === 0) {
    thUsedFallback = true
    thPapers = selectDailyCuratedPicks(DAILY_PICKS_FALLBACK_TH_WORKS, {
      dateISO,
      pool: 'th',
      count: 5,
      scimagoIndex: SCIMAGO_INDEX,
      tciIndex: TCI_INDEX,
      backfillWorks: DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
    })
  } else if (thPapers.length < 5) {
    // Supplement partial live TH picks with verified fallback pool so students always see 5 TH picks
    thUsedFallback = true
    thPapers = selectDailyCuratedPicks(
      [...thJournalWorks, ...DAILY_PICKS_FALLBACK_TH_WORKS],
      {
        dateISO,
        pool: 'th',
        count: 5,
        scimagoIndex: SCIMAGO_INDEX,
        tciIndex: TCI_INDEX,
        backfillWorks: [...thBackfillWorks, ...DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS],
      },
    )
  }

  const usedFallback = enUsedFallback || thUsedFallback
  const source: DailyPicksSource = usedFallback ? 'fallback' : 'live'
  const ttlSeconds = usedFallback ? FALLBACK_CACHE_TTL_SECONDS : LIVE_CACHE_TTL_SECONDS

  const body: DailyPicksResponse = {
    dateISO,
    dateTH,
    enPapers,
    thPapers,
    source,
  }

  const response = new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${ttlSeconds}`,
      'X-Cache': 'MISS',
      'X-Daily-Picks-Source': source,
    },
  })

  if (edgeCache) {
    waitUntil(edgeCache.put(cacheKeyRequest, response.clone()).catch(() => undefined))
  }

  return response
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  return handleDailyPicks(context)
}
