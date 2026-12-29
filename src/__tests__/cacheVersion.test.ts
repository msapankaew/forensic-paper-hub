import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSessionCache,
  DEFAULT_CACHE_TTL_MS,
  getCachedValue,
  getCachePrefix,
  pruneStaleBuildCaches,
  setCachedValue,
} from '../services/cache'
import { loadJournalDatasets } from '../services/openalex'
import { checkForAppUpdate } from '../utils/version'

describe('Build-scoped sessionStorage cache & stale build pruning', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    clearSessionCache()
  })

  it('namespaces sessionStorage entries by buildId and prunes legacy and older-build keys', () => {
    // Seed unrelated key, legacy v1 key, old build key, and current build key
    window.sessionStorage.setItem('unrelated_app_key', 'keep-me')
    window.sessionStorage.setItem('fph_oa_cache_v1:/api/openalex?q=old', '{"expiresAt":9999999999999,"data":{}}')
    setCachedValue('/api/openalex?q=prev', { ok: 'old' }, DEFAULT_CACHE_TTL_MS, 1000, '20261228-aaa1111')
    setCachedValue('/api/openalex?q=curr', { ok: 'new' }, DEFAULT_CACHE_TTL_MS, 1000, '20261229-bbb2222')

    expect(getCachePrefix('20261229-bbb2222')).toBe('fph_oa_cache_20261229-bbb2222:')
    expect(getCachedValue('/api/openalex?q=curr', 2000, '20261229-bbb2222')).toEqual({ ok: 'new' })

    const pruned = pruneStaleBuildCaches('20261229-bbb2222')
    expect(pruned).toBe(2)

    // Current build key and unrelated keys survive; stale keys are gone
    expect(getCachedValue('/api/openalex?q=curr', 2000, '20261229-bbb2222')).toEqual({ ok: 'new' })
    expect(getCachedValue('/api/openalex?q=prev', 2000, '20261228-aaa1111')).toBeNull()
    expect(window.sessionStorage.getItem('fph_oa_cache_v1:/api/openalex?q=old')).toBeNull()
    expect(window.sessionStorage.getItem('unrelated_app_key')).toBe('keep-me')
  })
})

describe('App version check (/version.json) & cache-busted JSON loading', () => {
  it('skips network fetch when running in dev mode', async () => {
    const fetchMock = vi.fn()
    const res = await checkForAppUpdate('dev', fetchMock as unknown as typeof fetch, 12345)
    expect(res).toEqual({ hasUpdate: false, latestBuildId: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('detects newer buildId when /version.json differs from currentBuildId', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ buildId: '20261229160500-newsha1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const res = await checkForAppUpdate(
      '20261229150000-oldsha0',
      fetchMock as unknown as typeof fetch,
      1700000000000,
    )
    expect(res).toEqual({ hasUpdate: true, latestBuildId: '20261229160500-newsha1' })
    expect(fetchMock).toHaveBeenCalledWith(
      '/version.json?t=1700000000000',
      expect.objectContaining({ cache: 'no-store' }),
    )
  })

  it('returns hasUpdate=false when buildId matches or on 404/network error', async () => {
    const sameFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ buildId: '20261229-same' }), { status: 200 }),
    )
    expect(
      await checkForAppUpdate('20261229-same', sameFetch as unknown as typeof fetch),
    ).toEqual({ hasUpdate: false, latestBuildId: '20261229-same' })

    const notFoundFetch = vi.fn().mockResolvedValue(new Response('Not Found', { status: 404 }))
    expect(
      await checkForAppUpdate('20261229-same', notFoundFetch as unknown as typeof fetch),
    ).toEqual({ hasUpdate: false, latestBuildId: null })

    const errFetch = vi.fn().mockRejectedValue(new Error('offline'))
    expect(
      await checkForAppUpdate('20261229-same', errFetch as unknown as typeof fetch),
    ).toEqual({ hasUpdate: false, latestBuildId: null })
  })

  it('appends ?v=buildId and cache: no-cache when loading SCImago and TCI JSON datasets', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ source: 'S', updatedAt: '2026-12', journals: [] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ source: 'T', updatedAt: '2026-12', journals: [] }), {
          status: 200,
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await loadJournalDatasets('20261229-abc1234')
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/data/scimago_forensic.json?v=20261229-abc1234',
      { cache: 'no-cache' },
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/data/tci_journals.json?v=20261229-abc1234',
      { cache: 'no-cache' },
    )

    vi.unstubAllGlobals()
  })
})
