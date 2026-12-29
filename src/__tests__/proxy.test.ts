import { describe, expect, it, vi } from 'vitest'
import {
  buildSafeCacheKeyUrl,
  buildUpstreamOpenAlexUrl,
  CACHE_VERSION,
  type EdgeCacheLike,
  extractAllowlistedParams,
  handleOpenAlexProxy,
} from '../../functions/api/openalex'

function createMemoryEdgeCache(): {
  cache: EdgeCacheLike
  keys: string[]
} {
  const store = new Map<string, Response>()
  const keys: string[] = []
  return {
    keys,
    cache: {
      async match(req: Request): Promise<Response | undefined> {
        const hit = store.get(req.url)
        return hit ? hit.clone() : undefined
      },
      async put(req: Request, res: Response): Promise<void> {
        keys.push(req.url)
        store.set(req.url, res.clone())
      },
    },
  }
}

describe('Cloudflare Pages Function /api/openalex proxy', () => {
  it('strictly allowlists only safe OpenAlex /works params and strips client api_key/unknown params', () => {
    const incoming = new URL(
      'https://forensic.pages.dev/api/openalex?search=touch+DNA&filter=type:article&sort=cited_by_count:desc&page=2&per-page=999&select=id,title&api_key=client_injected&mailto=evil@example.com&host=evil.com&path=/etc/passwd',
    )
    const clean = extractAllowlistedParams(incoming)

    expect(clean.get('search')).toBe('touch DNA')
    expect(clean.get('filter')).toBe('type:article')
    expect(clean.get('sort')).toBe('cited_by_count:desc')
    expect(clean.get('page')).toBe('2')
    // per-page capped to 50
    expect(clean.get('per-page')).toBe('50')
    expect(clean.get('select')).toBe('id,title')
    // Non-allowlisted params stripped
    expect(clean.has('api_key')).toBe(false)
    expect(clean.has('mailto')).toBe(false)
    expect(clean.has('host')).toBe(false)
    expect(clean.has('path')).toBe(false)
  })

  it('builds deterministic cache key URL without OPENALEX_API_KEY or OPENALEX_MAILTO', () => {
    const urlA = new URL('https://forensic.pages.dev/api/openalex?page=1&search=shedder&per-page=10')
    const urlB = new URL('https://forensic.pages.dev/api/openalex?per-page=10&search=shedder&page=1&evil=1')

    const keyA = buildSafeCacheKeyUrl(extractAllowlistedParams(urlA))
    const keyB = buildSafeCacheKeyUrl(extractAllowlistedParams(urlB))
    expect(CACHE_VERSION).toBe('v2')
    expect(keyA).toBe(keyB)
    expect(keyA).toContain('_cv=v2')
    expect(keyA).not.toContain('api_key')
    expect(keyA).not.toContain('mailto')

    const upstream = buildUpstreamOpenAlexUrl(extractAllowlistedParams(urlA), {
      OPENALEX_API_KEY: 'super-secret-oa-key',
      OPENALEX_MAILTO: 'lab@example.edu',
    })
    expect(upstream).toContain('https://api.openalex.org/works?')
    expect(upstream).not.toContain('_cv=')
    expect(upstream).toContain('api_key=super-secret-oa-key')
    expect(upstream).toContain('mailto=lab%40example.edu')
  })

  it('caches HTTP 200 responses with 1-hour TTL using a secret-free cache key and serves HIT on repeat', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const pending: Promise<unknown>[] = []
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ meta: { count: 1 }, results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const env = { OPENALEX_API_KEY: 'secret-token-xyz-999' }
    const req1 = new Request('https://forensic.pages.dev/api/openalex?search=touch+DNA&page=1')

    const res1 = await handleOpenAlexProxy(
      { request: req1, env, waitUntil: (p) => pending.push(p) },
      { fetchImpl: fetchMock as unknown as typeof fetch, edgeCache: cache },
    )
    await Promise.all(pending)

    expect(res1.status).toBe(200)
    expect(res1.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(res1.headers.get('X-Cache')).toBe('MISS')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('api_key=secret-token-xyz-999')

    // Verify stored Edge Cache key NEVER includes the secret API key
    expect(keys).toHaveLength(1)
    expect(keys[0]).not.toContain('secret-token-xyz-999')
    expect(keys[0]).not.toContain('api_key')

    // Second identical request should hit Edge Cache without calling upstream fetch again
    const req2 = new Request('https://forensic.pages.dev/api/openalex?page=1&search=touch+DNA')
    const res2 = await handleOpenAlexProxy(
      { request: req2, env, waitUntil: (p) => pending.push(p) },
      { fetchImpl: fetchMock as unknown as typeof fetch, edgeCache: cache },
    )
    expect(res2.status).toBe(200)
    expect(res2.headers.get('X-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('preserves HTTP 429 daily_budget structured errors without caching or leaking OPENALEX_API_KEY', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const secret = 'secret-token-leak-test'
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'Rate limit exceeded',
          message: `Insufficient budget for key ${secret}`,
          reason: 'daily_budget',
          retryAfter: 3600,
        }),
        { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '3600' } },
      ),
    )

    const res = await handleOpenAlexProxy(
      {
        request: new Request('https://forensic.pages.dev/api/openalex?search=shedder'),
        env: { OPENALEX_API_KEY: secret },
        waitUntil: () => undefined,
      },
      { fetchImpl: fetchMock as unknown as typeof fetch, edgeCache: cache },
    )

    expect(res.status).toBe(429)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(keys).toHaveLength(0)

    const bodyText = await res.text()
    expect(bodyText).not.toContain(secret)
    const body = JSON.parse(bodyText) as { reason?: string; message?: string; retryAfter?: number }
    expect(body.reason).toBe('daily_budget')
    expect(body.retryAfter).toBe(3600)
    expect(body.message).toContain('[REDACTED]')
  })

  it('rejects non-GET requests with HTTP 405 Method Not Allowed', async () => {
    const res = await handleOpenAlexProxy(
      {
        request: new Request('https://forensic.pages.dev/api/openalex?search=shedder', {
          method: 'POST',
        }),
        env: {},
        waitUntil: () => undefined,
      },
      { edgeCache: null },
    )
    expect(res.status).toBe(405)
  })
})
