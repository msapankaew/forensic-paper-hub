/**
 * Cloudflare Pages Function: /api/openalex
 *
 * Secure server-side proxy for OpenAlex /works with:
 * - Strict query parameter allowlist (search, filter, sort, page, per-page, select)
 * - Server-side secret injection (OPENALEX_API_KEY, optional OPENALEX_MAILTO)
 * - Cloudflare Edge Cache (caches.default) with 1-hour TTL (Cache-Control: public, max-age=3600)
 * - Normalized cache key that NEVER includes api_key or mailto
 * - Sanitized error passthrough (including HTTP 429 daily_budget) that NEVER leaks secrets
 */

export interface OpenAlexProxyEnv {
  OPENALEX_API_KEY?: string
  OPENALEX_MAILTO?: string
}

export interface EdgeCacheLike {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
}

export interface PagesFunctionContext {
  request: Request
  env: OpenAlexProxyEnv
  waitUntil(promise: Promise<unknown>): void
}

const OPENALEX_UPSTREAM_WORKS_URL = 'https://api.openalex.org/works'
const EDGE_CACHE_TTL_SECONDS = 3600 // 1 hour
export const CACHE_VERSION = 'v2'
const MAX_ISSN_FILTER_COUNT = 40
const MAX_PER_PAGE = 50
const MAX_PAGE = 100

export const ALLOWED_QUERY_PARAMS = [
  'search',
  'filter',
  'sort',
  'page',
  'per-page',
  'select',
] as const

type AllowedParam = (typeof ALLOWED_QUERY_PARAMS)[number]

function capFilterIssns(rawFilter: string): string {
  const prefix = 'primary_location.source.issn:'
  return rawFilter
    .split(',')
    .map((clause) => {
      const trimmed = clause.trim()
      if (!trimmed.startsWith(prefix)) {
        return trimmed
      }
      const issns = trimmed
        .slice(prefix.length)
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
      const uniqueCapped = Array.from(new Set(issns)).slice(0, MAX_ISSN_FILTER_COUNT)
      return `${prefix}${uniqueCapped.join('|')}`
    })
    .filter(Boolean)
    .join(',')
}

/**
 * Extracts and normalizes strictly allowlisted query parameters from an incoming request URL.
 * Any unrecognized parameters (including client-supplied api_key or mailto) are dropped.
 */
export function extractAllowlistedParams(inputUrl: URL): URLSearchParams {
  const clean = new URLSearchParams()

  // Preserve deterministic alphabetical key order for high edge-cache hit rate
  const sortedKeys = [...ALLOWED_QUERY_PARAMS].sort()
  for (const key of sortedKeys) {
    const raw = inputUrl.searchParams.get(key)
    if (raw === null) {
      continue
    }
    const trimmed = raw.trim()
    if (!trimmed) {
      continue
    }

    if (key === 'per-page') {
      const parsed = Number.parseInt(trimmed, 10)
      if (!Number.isFinite(parsed) || parsed < 1) {
        continue
      }
      clean.set(key, String(Math.min(parsed, MAX_PER_PAGE)))
    } else if (key === 'page') {
      const parsed = Number.parseInt(trimmed, 10)
      if (!Number.isFinite(parsed) || parsed < 1) {
        continue
      }
      clean.set(key, String(Math.min(parsed, MAX_PAGE)))
    } else if (key === 'filter') {
      const capped = capFilterIssns(trimmed)
      if (capped) {
        clean.set(key, capped)
      }
    } else {
      clean.set(key as AllowedParam, trimmed)
    }
  }

  return clean
}

/**
 * Builds a normalized Edge Cache key URL containing ONLY allowlisted public query parameters
 * plus the explicit CACHE_VERSION tag for clean future invalidation.
 * Guarantees OPENALEX_API_KEY and OPENALEX_MAILTO are never part of the cache key.
 */
export function buildSafeCacheKeyUrl(cleanParams: URLSearchParams): string {
  const keyParams = new URLSearchParams(cleanParams)
  keyParams.set('_cv', CACHE_VERSION)
  return `${OPENALEX_UPSTREAM_WORKS_URL}?${keyParams.toString()}`
}

/**
 * Builds the upstream OpenAlex /works URL with server-side secret api_key and optional mailto.
 */
export function buildUpstreamOpenAlexUrl(
  cleanParams: URLSearchParams,
  env: OpenAlexProxyEnv,
): string {
  const upstreamParams = new URLSearchParams(cleanParams)
  const mailto = env.OPENALEX_MAILTO?.trim()
  if (mailto) {
    upstreamParams.set('mailto', mailto)
  }
  const apiKey = env.OPENALEX_API_KEY?.trim()
  if (apiKey) {
    upstreamParams.set('api_key', apiKey)
  }
  const qs = upstreamParams.toString()
  return qs ? `${OPENALEX_UPSTREAM_WORKS_URL}?${qs}` : OPENALEX_UPSTREAM_WORKS_URL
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

/**
 * Testable core proxy handler used by Cloudflare Pages onRequestGet / onRequest.
 */
export async function handleOpenAlexProxy(
  context: PagesFunctionContext,
  options?: {
    fetchImpl?: typeof fetch
    edgeCache?: EdgeCacheLike | null
  },
): Promise<Response> {
  const { request, env, waitUntil } = context
  const fetchImpl = options?.fetchImpl ?? fetch
  const edgeCache =
    options?.edgeCache !== undefined ? options.edgeCache : getDefaultEdgeCache()

  if (request.method !== 'GET') {
    return new Response(
      JSON.stringify({ error: 'Method Not Allowed', message: 'Only GET requests are supported.' }),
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

  let incomingUrl: URL
  try {
    incomingUrl = new URL(request.url)
  } catch {
    return new Response(
      JSON.stringify({ error: 'Bad Request', message: 'Invalid request URL.' }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    )
  }

  const cleanParams = extractAllowlistedParams(incomingUrl)
  const cacheKeyUrl = buildSafeCacheKeyUrl(cleanParams)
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

  const upstreamUrl = buildUpstreamOpenAlexUrl(cleanParams, env)

  let upstreamRes: Response
  try {
    upstreamRes = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ForensicPaperHub-CloudflareProxy/1.0',
      },
    })
  } catch {
    return new Response(
      JSON.stringify({
        error: 'Bad Gateway',
        message: 'Unable to reach OpenAlex upstream API.',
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

  if (upstreamRes.status === 200) {
    const bodyText = await upstreamRes.text()
    const response = new Response(bodyText, {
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
  }

  // Sanitized structured error response (never caches errors and never leaks OPENALEX_API_KEY)
  let errorPayload: Record<string, unknown> = {
    error: upstreamRes.status === 429 ? 'Rate limit exceeded' : 'OpenAlex upstream error',
    status: upstreamRes.status,
  }

  try {
    const rawBody = (await upstreamRes.json()) as Record<string, unknown>
    if (typeof rawBody.error === 'string') {
      errorPayload.error = scrubSecret(rawBody.error, env.OPENALEX_API_KEY)
    }
    if (typeof rawBody.message === 'string') {
      errorPayload.message = scrubSecret(rawBody.message, env.OPENALEX_API_KEY)
    }
    if (typeof rawBody.reason === 'string') {
      errorPayload.reason = rawBody.reason
    }
    if (typeof rawBody.retryAfter === 'number') {
      errorPayload.retryAfter = rawBody.retryAfter
    }
  } catch {
    // Keep generic structured payload if upstream error is non-JSON
  }

  const errorHeaders: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }
  const retryAfterHeader = upstreamRes.headers.get('Retry-After')
  if (retryAfterHeader) {
    errorHeaders['Retry-After'] = retryAfterHeader
  }

  return new Response(JSON.stringify(errorPayload), {
    status: upstreamRes.status,
    headers: errorHeaders,
  })
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  return handleOpenAlexProxy(context)
}
