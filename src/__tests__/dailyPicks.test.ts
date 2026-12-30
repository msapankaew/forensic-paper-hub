import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildDailyPicksCacheKeyUrl,
  CACHE_VERSION,
  handleDailyPicks,
} from '../../functions/api/daily-picks'
import type { EdgeCacheLike } from '../../functions/api/openalex'
import { clearSessionCache } from '../services/cache'
import { fetchDailyPicks } from '../services/dailyPicks'
import type {
  DailyPicksResponse,
  OpenAlexWork,
  ScimagoJournal,
  TciJournal,
} from '../types/paper'
import {
  computeDayIndex,
  formatThaiDateFromISO,
  getBangkokDateISO,
  isEligibleDailyWork,
  rankDailyCandidates,
  scorePaperForDailyPick,
  selectDailyCuratedPicks,
} from '../utils/dailyRanking'
import dailyRankingSource from '../utils/dailyRanking.ts?raw'
import { buildScimagoIndex, buildTciIndex } from '../utils/issn'

const MOCK_SCIMAGO_INDEX: Map<string, ScimagoJournal> = buildScimagoIndex({
  source: 'Test SCImago',
  updatedAt: '2026-12',
  journals: [
    {
      title: 'Forensic Science International: Genetics',
      issns: ['18724973', '18780326'],
      issn_l: '18724973',
      quartile: 'Q1',
      categories: 'Genetics; Pathology and Forensic Medicine',
      isCoreForensic: true,
    },
    {
      title: 'Science & Justice',
      issns: ['13550306'],
      issn_l: '13550306',
      quartile: 'Q2',
      categories: 'Pathology and Forensic Medicine',
      isCoreForensic: true,
    },
    {
      title: 'Romanian Journal of Legal Medicine',
      issns: ['12218618'],
      issn_l: '12218618',
      quartile: 'Q4',
      categories: 'Pathology and Forensic Medicine',
      isCoreForensic: true,
    },
  ],
})

const MOCK_TCI_INDEX: Map<string, TciJournal> = buildTciIndex({
  source: 'Test TCI',
  updatedAt: '2026-12',
  journals: [
    {
      title: 'Journal of Criminology and Forensic Science',
      issns: ['24082430', '26730588'],
      issn_l: '24082430',
      tier: 'TCI กลุ่ม 1',
    },
    {
      title: 'Bulletin of the Department of Medical Sciences',
      issns: ['30571286'],
      issn_l: '30571286',
      tier: 'TCI กลุ่ม 2',
    },
  ],
})

function makeWork(overrides: Partial<OpenAlexWork> & { id: string }): OpenAlexWork {
  return {
    doi: `https://doi.org/10.1016/j.fsigen.${overrides.id.toLowerCase()}`,
    title: `Forensic study ${overrides.id}`,
    publication_year: 2025,
    publication_date: '2025-06-15',
    type: 'article',
    is_retracted: false,
    cited_by_count: 15,
    open_access: { is_oa: true, oa_url: `https://example.org/${overrides.id}` },
    primary_location: {
      landing_page_url: `https://example.org/${overrides.id}`,
      source: {
        display_name: 'Forensic Science International: Genetics',
        issn_l: '1872-4973',
        issn: ['1872-4973'],
      },
    },
    authorships: [{ author: { display_name: 'Jane Forensic' } }],
    abstract_inverted_index: { Touch: [0], DNA: [1], study: [2] },
    ...overrides,
  }
}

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

describe('Bangkok date utilities & zero Math.random hygiene', () => {
  it('computes Bangkok YYYY-MM-DD across UTC midnight boundary and formats Thai BE date', () => {
    // 2026-12-30 18:30 UTC is already 2026-12-31 01:30 Asia/Bangkok (+07:00)
    const utcEvening = new Date('2026-12-30T18:30:00Z')
    expect(getBangkokDateISO(utcEvening)).toBe('2026-12-31')
    expect(formatThaiDateFromISO('2026-12-30')).toBe('30 ธ.ค. 2569')
    expect(formatThaiDateFromISO('2026-01-05')).toBe('5 ม.ค. 2569')
    expect(computeDayIndex('2026-12-31') - computeDayIndex('2026-12-30')).toBe(1)
  })

  it('contains zero Math.random() calls in dailyRanking.ts source code', () => {
    expect(dailyRankingSource.length).toBeGreaterThan(0)
    expect(dailyRankingSource).not.toContain('Math.random')
  })
})

describe('Interest Scoring Algorithm & Strict Eligibility Filtering', () => {
  it('excludes errata, editorials, letters, paratext, retracted works, empty titles, and invalid URLs', () => {
    expect(isEligibleDailyWork(makeWork({ id: 'W-OK-ART', type: 'article' }))).toBe(true)
    expect(isEligibleDailyWork(makeWork({ id: 'W-OK-REV', type: 'review' }))).toBe(true)
    expect(isEligibleDailyWork(makeWork({ id: 'W-ERR', type: 'erratum' }))).toBe(false)
    expect(isEligibleDailyWork(makeWork({ id: 'W-ED', type: 'editorial' }))).toBe(false)
    expect(isEligibleDailyWork(makeWork({ id: 'W-LET', type: 'letter' }))).toBe(false)
    expect(isEligibleDailyWork(makeWork({ id: 'W-PARA', type: 'paratext' }))).toBe(false)
    expect(isEligibleDailyWork(makeWork({ id: 'W-RET', is_retracted: true }))).toBe(false)
    expect(
      isEligibleDailyWork(makeWork({ id: 'W-EMPTY', title: '   ', display_name: '' })),
    ).toBe(false)
    expect(
      isEligibleDailyWork(
        makeWork({
          id: 'W-NOURL',
          doi: null,
          open_access: { is_oa: false, oa_url: null },
          primary_location: { landing_page_url: 'javascript:alert(1)', source: null },
        }),
      ),
    ).toBe(false)
    expect(
      isEligibleDailyWork(
        makeWork({ id: 'W-TITLE-ERR', title: 'Erratum: Touch DNA deposition' }),
      ),
    ).toBe(false)
  })

  it('scores recent high-velocity Q1/TCI 1 papers with abstract + OA strictly higher than old/low-quality/abstract-less papers', () => {
    const q1Journal = MOCK_SCIMAGO_INDEX.get('18724973') ?? null
    const q4Journal = MOCK_SCIMAGO_INDEX.get('12218618') ?? null
    const tci1Journal = MOCK_TCI_INDEX.get('24082430') ?? null

    const highEn = scorePaperForDailyPick({
      pool: 'en',
      currentYear: 2026,
      publicationYear: 2025,
      citedByCount: 20,
      scimagoMatch: q1Journal,
      tciMatch: null,
      resolvedUrl: 'https://doi.org/10.1016/j.fsigen.2025.001',
      abstractText: 'Comprehensive study of shedder status and touch DNA.',
      isOpenAccess: true,
      type: 'review',
    })
    // Q1 (40) + core (15) = 55; velocity = min(30, round((20/1.5)*3)) = 30; recency (1y) = 20; abstract (12) + OA (8) + review (6) = 26 -> 131
    expect(highEn.journalQuality).toBe(55)
    expect(highEn.velocity).toBe(30)
    expect(highEn.recency).toBe(20)
    expect(highEn.readabilityAccess).toBe(26)
    expect(highEn.total).toBe(131)

    const lowEn = scorePaperForDailyPick({
      pool: 'en',
      currentYear: 2026,
      publicationYear: 2018,
      citedByCount: 1,
      scimagoMatch: q4Journal,
      tciMatch: null,
      resolvedUrl: 'https://doi.org/10.1016/j.old.2018.001',
      abstractText: null,
      isOpenAccess: false,
      type: 'article',
    })
    expect(lowEn.total).toBeLessThan(highEn.total - 80)

    const highTh = scorePaperForDailyPick({
      pool: 'th',
      currentYear: 2026,
      publicationYear: 2025,
      citedByCount: 14,
      scimagoMatch: null,
      tciMatch: tci1Journal,
      resolvedUrl: 'https://so02.tci-thaijo.org/index.php/forensic/article/view/999',
      abstractText: 'การศึกษาดีเอ็นเอสัมผัสบนวัตถุพยาน',
      isOpenAccess: true,
      type: 'article',
    })
    // TCI 1 (35) + ThaiJO (15) = 50; velocity cap 25; recency (1y) = 20; abstract (12) + OA/ThaiJO (8) = 20 -> 115
    expect(highTh.journalQuality).toBe(50)
    expect(highTh.velocity).toBe(25)
    expect(highTh.recency).toBe(20)
    expect(highTh.readabilityAccess).toBe(20)
    expect(highTh.total).toBe(115)

    // TH allows up to 7 years recency (+3)
    const olderTh = scorePaperForDailyPick({
      pool: 'th',
      currentYear: 2026,
      publicationYear: 2020,
      citedByCount: 0,
      scimagoMatch: null,
      tciMatch: null,
      resolvedUrl: 'https://example.org/th-old',
      abstractText: null,
      isOpenAccess: false,
      type: 'article',
    })
    expect(olderTh.recency).toBe(3)
    expect(olderTh.total).toBeLessThan(highTh.total)
  })

  it('deduplicates strictly by OpenAlex ID and normalized DOI and ranks high-quality picks above low-quality picks', () => {
    const works: OpenAlexWork[] = [
      makeWork({
        id: 'W-HIGH',
        doi: 'https://doi.org/10.1016/j.fsigen.2026.100',
        title: 'Shedder status evaluation using Diamond Dye on fingermarks',
        publication_year: 2026,
        cited_by_count: 18,
      }),
      makeWork({
        id: 'W-HIGH-DUP-DOI',
        doi: 'DOI:10.1016/J.FSIGEN.2026.100',
        title: 'Duplicate DOI record with lower citations',
        publication_year: 2026,
        cited_by_count: 1,
      }),
      makeWork({
        id: 'W-LOW',
        doi: 'https://doi.org/10.9999/old.2016.1',
        title: 'Old unranked forensic note',
        publication_year: 2016,
        cited_by_count: 0,
        open_access: { is_oa: false },
        abstract_inverted_index: null,
        primary_location: {
          landing_page_url: 'https://example.org/old',
          source: { display_name: 'Unranked Journal', issn: ['9999-9999'] },
        },
      }),
      makeWork({ id: 'W-RETRACTED', is_retracted: true }),
      makeWork({ id: 'W-ERRATUM', type: 'erratum' }),
    ]

    const ranked = rankDailyCandidates(works, {
      pool: 'en',
      currentYear: 2026,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })

    expect(ranked.map((p) => p.id)).toEqual(['W-HIGH', 'W-LOW'])
    expect(ranked[0].interestScore).toBeGreaterThan(ranked[1].interestScore)
  })
})

describe('Non-random daily rotation, topic diversity & Thai 5-paper backfill', () => {
  const trackTitles = [
    'Shedder status propensity across human hands',
    'Touch DNA recovery from glass surfaces',
    'Latent DNA visualization with Diamond Dye fluorescence',
    'Direct PCR and double swab collection efficiency',
    'Secondary DNA transfer and persistence on fabric',
    'Forensic genetics STR profiling with probabilistic genotyping',
  ]

  function buildRichEnPool(count: number): OpenAlexWork[] {
    return Array.from({ length: count }, (_, idx) =>
      makeWork({
        id: `W-EN-${String(idx + 1).padStart(2, '0')}`,
        title: `${trackTitles[idx % trackTitles.length]} #${idx + 1}`,
        publication_year: 2025 - (idx % 2),
        publication_date: `2025-0${(idx % 9) + 1}-10`,
        cited_by_count: 25 - (idx % 10),
        type: idx % 4 === 0 ? 'review' : 'article',
      }),
    )
  }

  it('is strictly deterministic for the same Bangkok date and never invokes Math.random', () => {
    const randomSpy = vi.spyOn(Math, 'random')
    const pool = buildRichEnPool(20)

    const run1 = selectDailyCuratedPicks(pool, {
      dateISO: '2026-12-30',
      pool: 'en',
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })
    const run2 = selectDailyCuratedPicks(pool, {
      dateISO: '2026-12-30',
      pool: 'en',
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })

    expect(run1).toHaveLength(5)
    expect(run1).toEqual(run2)
    expect(randomSpy).not.toHaveBeenCalled()

    // Topic diversity: all 5 picks come from distinct Forensic Lab tracks
    const distinctTracks = new Set(run1.map((p) => p.trackId))
    expect(distinctTracks.size).toBe(5)
    randomSpy.mockRestore()
  })

  it('rotates deterministically across consecutive Bangkok dates without repeating the same 5 papers', () => {
    const pool = buildRichEnPool(20)

    const day1 = selectDailyCuratedPicks(pool, {
      dateISO: '2026-12-30',
      pool: 'en',
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })
    const day2 = selectDailyCuratedPicks(pool, {
      dateISO: '2026-12-31',
      pool: 'en',
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })
    const day3 = selectDailyCuratedPicks(pool, {
      dateISO: '2027-01-01',
      pool: 'en',
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
    })

    const ids1 = new Set(day1.map((p) => p.id))
    const ids2 = new Set(day2.map((p) => p.id))
    const ids3 = new Set(day3.map((p) => p.id))

    expect([...ids1]).not.toEqual([...ids2])
    expect([...ids2]).not.toEqual([...ids3])
    // With a 20-paper pool and 5 picks/day, consecutive days have zero overlap
    const overlap12 = [...ids1].filter((id) => ids2.has(id))
    const overlap23 = [...ids2].filter((id) => ids3.has(id))
    expect(overlap12).toHaveLength(0)
    expect(overlap23).toHaveLength(0)
  })

  it('guarantees 5 Thai picks via Thai-affiliated backfill tagged นักวิจัยไทย when TH journals have < 5 eligible papers', () => {
    const primaryThJournalWorks: OpenAlexWork[] = [
      makeWork({
        id: 'W-TH-J1',
        title: 'การตรวจดีเอ็นเอสัมผัสบนรอยลายนิ้วมือแฝง',
        primary_location: {
          landing_page_url: 'https://so02.tci-thaijo.org/index.php/forensic/article/view/101',
          source: {
            display_name: 'Journal of Criminology and Forensic Science',
            issn_l: '2408-2430',
            issn: ['2408-2430'],
            country_code: 'TH',
          },
        },
      }),
      makeWork({
        id: 'W-TH-J2',
        title: 'การตรวจพิสูจน์บุคคลด้วยเครื่องหมาย STR ในงานนิติวิทยาศาสตร์',
        primary_location: {
          landing_page_url: 'https://he02.tci-thaijo.org/index.php/dmsc/article/view/202',
          source: {
            display_name: 'Bulletin of the Department of Medical Sciences',
            issn_l: '3057-1286',
            issn: ['3057-1286'],
            country_code: 'TH',
          },
        },
      }),
    ]

    const backfillWorks: OpenAlexWork[] = [
      // Duplicate of primary should be skipped
      primaryThJournalWorks[0],
      makeWork({
        id: 'W-TH-BF1',
        title: 'Touch DNA shedder status among Thai population',
        cited_by_count: 18,
      }),
      makeWork({
        id: 'W-TH-BF2',
        title: 'Latent DNA visualization with Diamond Dye in humid climate',
        cited_by_count: 14,
      }),
      makeWork({
        id: 'W-TH-BF3',
        title: 'Direct PCR STR profiling from biological evidence',
        cited_by_count: 12,
      }),
      makeWork({
        id: 'W-TH-BF4',
        title: 'Forensic DNA transfer and persistence on cotton fabrics',
        cited_by_count: 10,
      }),
    ]

    const thPicks = selectDailyCuratedPicks(primaryThJournalWorks, {
      dateISO: '2026-12-30',
      pool: 'th',
      count: 5,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      backfillWorks,
    })

    expect(thPicks).toHaveLength(5)
    // First 2 are from TH journals
    expect(thPicks[0].id).toBe('W-TH-J1')
    expect(thPicks[0].highlightReason).toContain('TCI กลุ่ม 1')
    expect(thPicks[0].highlightReason).toContain('บทความ ThaiJO')
    expect(thPicks[1].id).toBe('W-TH-J2')
    expect(thPicks[1].isThaiAffiliatedBackfill).toBeUndefined()

    // Remaining 3 are Thai-affiliated backfill clearly tagged นักวิจัยไทย
    const backfilled = thPicks.slice(2)
    expect(backfilled).toHaveLength(3)
    for (const pick of backfilled) {
      expect(pick.isThaiAffiliatedBackfill).toBe(true)
      expect(pick.highlightReason).toContain('นักวิจัยไทย')
      expect(pick.highlightReason).toContain('Q1')
    }
    // Zero duplicates
    expect(new Set(thPicks.map((p) => p.id)).size).toBe(5)
  })
})

describe('Cloudflare Pages Function /api/daily-picks', () => {
  it('rejects non-GET methods with HTTP 405 Method Not Allowed', async () => {
    const res = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks', {
          method: 'POST',
        }),
        env: {},
        waitUntil: () => undefined,
      },
      { edgeCache: null },
    )
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toBe('GET')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('caches HTTP 200 with 24h TTL keyed by Bangkok date without leaking OPENALEX_API_KEY and serves HIT on repeat', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const pending: Promise<unknown>[] = []
    const secret = 'super-secret-daily-key-777'

    const enResults = Array.from({ length: 8 }, (_, idx) =>
      makeWork({
        id: `W-API-EN-${idx + 1}`,
        title: `Touch DNA forensic study ${idx + 1}`,
        cited_by_count: 20 - idx,
      }),
    )
    const thResults = Array.from({ length: 2 }, (_, idx) =>
      makeWork({
        id: `W-API-TH-${idx + 1}`,
        title: `งานวิจัยนิติวิทยาศาสตร์ไทย ${idx + 1}`,
        primary_location: {
          landing_page_url: `https://so02.tci-thaijo.org/index.php/forensic/article/view/${idx + 1}`,
          source: {
            display_name: 'Journal of Criminology and Forensic Science',
            issn_l: '2408-2430',
            issn: ['2408-2430'],
            country_code: 'TH',
          },
        },
      }),
    )
    const thBackfillResults = Array.from({ length: 5 }, (_, idx) =>
      makeWork({
        id: `W-API-THBF-${idx + 1}`,
        title: `Forensic STR analysis by Thai researchers ${idx + 1}`,
        cited_by_count: 15 - idx,
      }),
    )

    const fetchMock = vi.fn().mockImplementation((inputUrl: RequestInfo | URL) => {
      const urlStr = String(inputUrl)
      if (urlStr.includes('authorships.institutions.country_code%3ATH')) {
        return Promise.resolve(
          new Response(JSON.stringify({ meta: { count: 5 }, results: thBackfillResults }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (urlStr.includes('primary_location.source.country_code%3ATH')) {
        return Promise.resolve(
          new Response(JSON.stringify({ meta: { count: 2 }, results: thResults }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(
        new Response(JSON.stringify({ meta: { count: 8 }, results: enResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    })

    const fixedNow = new Date('2026-12-30T08:00:00Z') // 15:00 Asia/Bangkok -> 2026-12-30
    const env = { OPENALEX_API_KEY: secret, OPENALEX_MAILTO: 'lab@example.edu' }

    const res1 = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks'),
        env,
        waitUntil: (p) => pending.push(p),
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: cache,
        now: fixedNow,
      },
    )
    await Promise.all(pending)

    expect(res1.status).toBe(200)
    expect(res1.headers.get('Cache-Control')).toBe('public, max-age=86400')
    expect(res1.headers.get('X-Cache')).toBe('MISS')

    // 3 upstream calls: EN pool + TH journal pool + TH backfill (since TH journal eligible = 2 < 10)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    for (const call of fetchMock.mock.calls) {
      expect(String(call[0])).toContain(`api_key=${secret}`)
      expect(String(call[0])).toContain('select=')
    }

    // Cache key is strictly keyed by Bangkok date and version, NEVER includes secrets
    expect(CACHE_VERSION).toBe('dp-v1')
    expect(keys).toHaveLength(1)
    expect(keys[0]).toBe(buildDailyPicksCacheKeyUrl('2026-12-30'))
    expect(keys[0]).toContain('date=2026-12-30')
    expect(keys[0]).toContain('_cv=dp-v1')
    expect(keys[0]).not.toContain(secret)
    expect(keys[0]).not.toContain('api_key')
    expect(keys[0]).not.toContain('mailto')

    const bodyText = await res1.text()
    expect(bodyText).not.toContain(secret)
    const parsed = JSON.parse(bodyText) as DailyPicksResponse
    expect(parsed.dateISO).toBe('2026-12-30')
    expect(parsed.dateTH).toBe('30 ธ.ค. 2569')
    expect(parsed.enPapers).toHaveLength(5)
    expect(parsed.thPapers).toHaveLength(5)

    // Repeat request on same Bangkok date serves Edge Cache HIT with 0 new upstream calls
    const res2 = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks'),
        env,
        waitUntil: (p) => pending.push(p),
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: cache,
        now: fixedNow,
      },
    )
    expect(res2.status).toBe(200)
    expect(res2.headers.get('X-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('sanitizes upstream error responses with Cache-Control: no-store and scrubs OPENALEX_API_KEY', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const secret = 'secret-daily-error-leak-test'

    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: 'Rate limit exceeded',
            message: `Daily budget exhausted for ${secret}`,
            reason: 'daily_budget',
          }),
          { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '1800' } },
        ),
      ),
    )

    const res = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks'),
        env: { OPENALEX_API_KEY: secret },
        waitUntil: () => undefined,
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: cache,
        now: new Date('2026-12-30T08:00:00Z'),
      },
    )

    expect(res.status).toBe(429)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(keys).toHaveLength(0)
    const text = await res.text()
    expect(text).not.toContain(secret)
    expect(text).toContain('[REDACTED]')
  })
})

describe('Frontend dailyPicks service caching & local fallback', () => {
  beforeEach(() => {
    clearSessionCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('caches /api/daily-picks by APP_BUILD_ID + Bangkok date and falls back to direct OpenAlex on 404/HTML', async () => {
    const mockPayload: DailyPicksResponse = {
      dateISO: '2026-12-30',
      dateTH: '30 ธ.ค. 2569',
      enPapers: [],
      thPapers: [],
    }
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify(mockPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const fixedNow = new Date('2026-12-30T08:00:00Z')
    const first = await fetchDailyPicks({
      scimagoDataset: null,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      now: fixedNow,
      buildId: 'build-1',
    })
    expect(first.fromCache).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const second = await fetchDailyPicks({
      scimagoDataset: null,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      now: fixedNow,
      buildId: 'build-1',
    })
    expect(second.fromCache).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Next Bangkok day invalidates cache cleanly
    const nextDay = await fetchDailyPicks({
      scimagoDataset: null,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      now: new Date('2026-12-31T08:00:00Z'),
      buildId: 'build-1',
    })
    expect(nextDay.fromCache).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // Fallback when /api/daily-picks returns HTML (vite preview)
    clearSessionCache()
    const previewFetch = vi.fn().mockImplementation((url: RequestInfo | URL) => {
      const s = String(url)
      if (s === '/api/daily-picks') {
        return Promise.resolve(
          new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
        )
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            meta: { count: 1, page: 1, per_page: 50 },
            results: [makeWork({ id: 'W-FALLBACK-1', title: 'Touch DNA fallback paper' })],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    })
    vi.stubGlobal('fetch', previewFetch)

    const fallbackRes = await fetchDailyPicks({
      scimagoDataset: null,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      now: fixedNow,
      buildId: 'build-2',
    })
    expect(fallbackRes.data.enPapers.length).toBeGreaterThan(0)
    expect(fallbackRes.data.dateTH).toBe('30 ธ.ค. 2569')
  })
})
