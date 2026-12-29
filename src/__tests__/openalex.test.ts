import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSessionCache,
  DEFAULT_CACHE_TTL_MS,
  getCachedValue,
  setCachedValue,
} from '../services/cache'
import {
  buildOpenAlexUrl,
  capIssnFilters,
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

describe('OpenAlex service caching, HTTP 429, and AbortController cancellation', () => {
  beforeEach(() => {
    clearSessionCache()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('serves duplicate queries from sessionStorage cache without refetching', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => SAMPLE_RESPONSE,
    })
    vi.stubGlobal('fetch', fetchMock)

    const first = await searchOpenAlexWorks({ search: '"touch DNA"' })
    expect(first.fromCache).toBe(false)
    expect(first.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const second = await searchOpenAlexWorks({ search: '"touch DNA"' })
    expect(second.fromCache).toBe(true)
    expect(second.papers).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('propagates AbortError cleanly when AbortController cancels in-flight fetch', async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new DOMException('Aborted', 'AbortError')
          reject(abortErr)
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

  it('throws OpenAlexError with isRateLimit=true on HTTP 429 and detects daily_budget reason', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ reason: 'daily_budget' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchOpenAlexWorks({ search: '"rate limit test"' })).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OpenAlexError &&
        err.status === 429 &&
        err.isRateLimit === true &&
        err.message.includes('VITE_OPENALEX_API_KEY'),
    )
  })

  it('defensively caps primary_location.source.issn filter to 40 ISSNs and supports optional api_key', () => {
    const manyIssns = Array.from({ length: 65 }, (_, i) => `1000-${String(1000 + i)}`)
    const capped = capIssnFilters([
      `primary_location.source.issn:${manyIssns.join('|')}`,
      'type:article',
    ])
    const issnClause = capped[0].replace('primary_location.source.issn:', '')
    expect(issnClause.split('|')).toHaveLength(40)
    expect(capped[1]).toBe('type:article')

    const url = buildOpenAlexUrl({
      search: '"touch DNA"',
      filters: [`primary_location.source.issn:${manyIssns.join('|')}`],
      apiKey: 'demo-key-123',
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('api_key')).toBe('demo-key-123')
    const filterVal = parsed.searchParams.get('filter') ?? ''
    expect(filterVal.replace('primary_location.source.issn:', '').split('|')).toHaveLength(40)
  })
})
