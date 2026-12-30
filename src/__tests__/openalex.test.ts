import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSessionCache,
  DEFAULT_CACHE_TTL_MS,
  getCachedValue,
  setCachedValue,
} from '../services/cache'
import {
  buildOpenAlexUrl,
  buildProxyOpenAlexUrl,
  capIssnFilters,
  OPENALEX_DIRECT_ENDPOINT,
  OPENALEX_PROXY_ENDPOINT,
  OpenAlexError,
  searchOpenAlexWorks,
} from '../services/openalex'
import type { OpenAlexResponse } from '../types/paper'

const SAMPLE_RESPONSE: OpenAlexResponse = {
  meta: { count: 1, page: 1, per_page: 10 },
  results: [
    {
      id: 'https://openalex.org/W12345',
      title: 'Touch DNA deposition on glass substrates',
      publication_year: 2025,
      cited_by_count: 18,
      doi: 'https://doi.org/10.1016/j.fsigen.2025.100001',
      open_access: { is_oa: true },
      primary_location: {
        landing_page_url: 'https://doi.org/10.1016/j.fsigen.2025.100001',
        source: {
          display_name: 'Forensic Science International: Genetics',
          issn_l: '1872-4973',
          issn: ['1872-4973', '1878-0326'],
        },
      },
      authorships: [{ author: { display_name: 'Jane Doe' } }],
      abstract_inverted_index: { Touch: [0], DNA: [1], 'study.': [2] },
    },
  ],
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('SessionCache TTL hit & expiry', () => {
  beforeEach(() => {
    clearSessionCache()
  })

  it('returns cached value before TTL expires and null after expiry', () => {
    const t0 = 1_700_000_000_000
    setCachedValue('key-1', { ok: true }, DEFAULT_CACHE_TTL_MS, t0)

    expect(getCachedValue<{ ok: boolean }>('key-1', t0 + 5_000)).toEqual({ ok: true })
    expect(
      getCachedValue<{ ok: boolean }>('key-1', t0 + DEFAULT_CACHE_TTL_MS + 1),
    ).toBeNull()
  })
})

describe('OpenAlex service proxy routing, fallback, caching, HTTP 429, and AbortController', () => {
  beforeEach(() => {
    clearSessionCache()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('calls /api/openalex proxy by default and serves duplicate queries from sessionStorage cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue(makeJsonResponse(SAMPLE_RESPONSE, 200))
    vi.stubGlobal('fetch', fetchMock)

    const first = await searchOpenAlexWorks({ search: '"touch DNA"' })
    expect(first.fromCache).toBe(false)
    expect(first.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^\/api\/openalex\?/)
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('api_key')

    const second = await searchOpenAlexWorks({ search: '"touch DNA"' })
    expect(second.fromCache).toBe(true)
    expect(second.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back cleanly to direct OpenAlex API when /api/openalex returns HTTP 404', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(makeJsonResponse(SAMPLE_RESPONSE, 200))
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchOpenAlexWorks({ search: '"shedder status"' })
    expect(result.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0][0])).toContain(OPENALEX_PROXY_ENDPOINT)
    expect(String(fetchMock.mock.calls[1][0])).toContain(OPENALEX_DIRECT_ENDPOINT)
  })

  it('falls back cleanly to direct OpenAlex API when /api/openalex returns SPA text/html (local vite preview)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
      )
      .mockResolvedValueOnce(makeJsonResponse(SAMPLE_RESPONSE, 200))
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchOpenAlexWorks({ search: '"trace DNA"' })
    expect(result.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1][0])).toContain(OPENALEX_DIRECT_ENDPOINT)
  })

  it('propagates AbortError cleanly when AbortController cancels in-flight fetch', async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const promise = searchOpenAlexWorks({
      search: '"shedder status"',
      signal: controller.signal,
    })
    controller.abort()

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('does NOT fallback on HTTP 429 from proxy and surfaces structured daily_budget error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(makeJsonResponse({ reason: 'daily_budget' }, 429))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchOpenAlexWorks({ search: '"rate limit test"' })).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OpenAlexError &&
        err.status === 429 &&
        err.isRateLimit === true &&
        err.message.includes('OPENALEX_API_KEY'),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('NEVER falls back to unauthenticated api.openalex.org on non-localhost hostnames (e.g. *.pages.dev)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Not Found', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      searchOpenAlexWorks({
        search: '"shedder status"',
        hostname: 'forensic-paper-hub.pages.dev',
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof OpenAlexError && err.status === 404)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain(OPENALEX_PROXY_ENDPOINT)
  })

  it('defensively caps primary_location.source.issn filter to 40 ISSNs and never includes api_key', () => {
    const manyIssns = Array.from({ length: 65 }, (_, i) => `1000-${String(1000 + i)}`)
    const capped = capIssnFilters([
      `primary_location.source.issn:${manyIssns.join('|')}`,
      'type:article',
    ])
    const issnClause = capped[0].replace('primary_location.source.issn:', '')
    expect(issnClause.split('|')).toHaveLength(40)
    expect(capped[1]).toBe('type:article')

    const proxyUrl = buildProxyOpenAlexUrl({
      search: '"touch DNA"',
      filters: [`primary_location.source.issn:${manyIssns.join('|')}`],
    })
    expect(proxyUrl).toMatch(/^\/api\/openalex\?/)
    expect(proxyUrl).not.toContain('api_key')

    const directUrl = buildOpenAlexUrl({
      search: '"touch DNA"',
      filters: [`primary_location.source.issn:${manyIssns.join('|')}`],
    })
    const parsed = new URL(directUrl)
    expect(parsed.searchParams.has('api_key')).toBe(false)
    const filterVal = parsed.searchParams.get('filter') ?? ''
    expect(filterVal.replace('primary_location.source.issn:', '').split('|')).toHaveLength(40)
  })
})
