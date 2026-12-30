/**
 * Cloudflare Pages Function: /api/daily-picks
 *
 * Returns 5 curated English forensic papers + 5 curated Thai forensic papers
 * selected by the strictly non-random Interest Scoring Algorithm, rotating
 * deterministically each day in Asia/Bangkok time and cached at the Cloudflare
 * Edge for 24 hours (Cache-Control: public, max-age=86400).
 *
 * Security invariants:
 * - GET-only (returns HTTP 405 for non-GET)
 * - Reads OPENALEX_API_KEY and optional OPENALEX_MAILTO server-side only
 * - Edge Cache key contains ONLY Bangkok date + CACHE_VERSION (never secrets)
 * - Upstream errors are sanitized (scrubbing any secret) with Cache-Control: no-store
 */

import scimagoRaw from '../../public/data/scimago_forensic.json'
import tciRaw from '../../public/data/tci_journals.json'
import type {
  DailyPicksResponse,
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
const EDGE_CACHE_TTL_SECONDS = 86_400 // 24 hours
export const CACHE_VERSION = 'dp-v1'
const THAI_BACKFILL_THRESHOLD = 10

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

async function fetchOpenAlexPool(
  params: URLSearchParams,
  env: OpenAlexProxyEnv,
  fetchImpl: typeof fetch,
): Promise<OpenAlexWork[]> {
  const upstreamUrl = buildUpstreamUrl(params, env)

  let res: Response
  try {
    res = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ForensicPaperHub-DailyPicks/1.0',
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

/**
 * Testable core handler for GET /api/daily-picks.
 */
export async function handleDailyPicks(
  context: PagesFunctionContext,
  options?: {
    fetchImpl?: typeof fetch
    edgeCache?: EdgeCacheLike | null
    now?: Date
  },
): Promise<Response> {
  const { request, env, waitUntil } = context
  const fetchImpl = options?.fetchImpl ?? fetch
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

  try {
    const enParams = buildEnDailyPicksQueryParams(currentYear, SCIMAGO_DATASET)
    const thJournalParams = buildThJournalDailyPicksQueryParams(currentYear)

    const [enWorks, thJournalWorks] = await Promise.all([
      fetchOpenAlexPool(enParams, env, fetchImpl),
      fetchOpenAlexPool(thJournalParams, env, fetchImpl),
    ])

    const eligibleThJournalCount = thJournalWorks.filter(isEligibleDailyWork).length
    let thBackfillWorks: OpenAlexWork[] = []

    if (eligibleThJournalCount < THAI_BACKFILL_THRESHOLD) {
      const thBackfillParams = buildThBackfillDailyPicksQueryParams(currentYear)
      try {
        thBackfillWorks = await fetchOpenAlexPool(thBackfillParams, env, fetchImpl)
      } catch (err) {
        // If we already have some TH journal candidates, degrade gracefully rather than failing the whole feed
        if (eligibleThJournalCount === 0) {
          throw err
        }
      }
    }

    const enPapers = selectDailyCuratedPicks(enWorks, {
      dateISO,
      pool: 'en',
      count: 5,
      scimagoIndex: SCIMAGO_INDEX,
      tciIndex: TCI_INDEX,
    })

    const thPapers = selectDailyCuratedPicks(thJournalWorks, {
      dateISO,
      pool: 'th',
      count: 5,
      scimagoIndex: SCIMAGO_INDEX,
      tciIndex: TCI_INDEX,
      backfillWorks: thBackfillWorks,
    })

    const body: DailyPicksResponse = {
      dateISO,
      dateTH,
      enPapers,
      thPapers,
    }

    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${EDGE_CACHE_TTL_SECONDS}`,
        'X-Cache': 'MISS',
      },
    })

    if (edgeCache) {
      waitUntil(edgeCache.put(cacheKeyRequest, response.clone()).catch(() => undefined))
    }

    return response
  } catch (err) {
    if (err instanceof UpstreamOpenAlexError) {
      const errorPayload: Record<string, unknown> = {
        error: err.status === 429 ? 'Rate limit exceeded' : 'OpenAlex upstream error',
        message: scrubSecret(err.message, env.OPENALEX_API_KEY),
        status: err.status,
      }
      if (err.reason) {
        errorPayload.reason = err.reason
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }
      if (err.retryAfterHeader) {
        headers['Retry-After'] = err.retryAfterHeader
      }
      return new Response(JSON.stringify(errorPayload), {
        status: err.status,
        headers,
      })
    }

    return new Response(
      JSON.stringify({
        error: 'Bad Gateway',
        message: 'Unable to load daily curated picks.',
      }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    )
  }
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  return handleDailyPicks(context)
}
