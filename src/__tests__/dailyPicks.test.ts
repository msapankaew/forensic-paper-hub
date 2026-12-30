import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildDailyPicksCacheKeyUrl,
  CACHE_VERSION,
  DAILY_PICKS_USER_AGENT,
  handleDailyPicks,
  RETRY_BACKOFF_MS,
  SEQUENTIAL_GAP_MS,
} from '../../functions/api/daily-picks'
import type { EdgeCacheLike } from '../../functions/api/openalex'
import {
  DAILY_PICKS_FALLBACK_EN_WORKS,
  DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
  DAILY_PICKS_FALLBACK_TH_WORKS,
} from '../data/dailyPicksFallback'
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
  countSearchBooleanOperators,
  formatThaiDateFromISO,
  getBangkokDateISO,
  isEligibleDailyWork,
  MAX_DAILY_PICKS_BOOLEAN_OPERATORS,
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
  const noopSleep = vi.fn(async () => undefined)

  beforeEach(() => {
    noopSleep.mockClear()
  })

  it('rejects non-GET methods with HTTP 405 Method Not Allowed', async () => {
    const res = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks', {
          method: 'POST',
        }),
        env: {},
        waitUntil: () => undefined,
      },
      { edgeCache: null, sleepImpl: noopSleep },
    )
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toBe('GET')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('enforces <= 3 boolean operators on every upstream OpenAlex URL, fetches sequentially without concurrent bursts, uses dp-v2 cache with 24h TTL, and never leaks OPENALEX_API_KEY', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const pending: Promise<unknown>[] = []
    const secret = 'super-secret-daily-key-777'
    const sleepDurations: number[] = []
    const recordSleep = vi.fn(async (ms: number) => {
      sleepDurations.push(ms)
    })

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

    let inFlight = 0
    let maxInFlight = 0
    const callOrder: string[] = []

    const fetchMock = vi.fn().mockImplementation(async (inputUrl: RequestInfo | URL, init?: RequestInit) => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      // Yield a microtask so any accidental Promise.all concurrency is deterministically caught
      await Promise.resolve()

      const headers = init?.headers as Record<string, string> | undefined
      expect(headers?.['User-Agent']).toBe(DAILY_PICKS_USER_AGENT)

      const urlStr = String(inputUrl)
      try {
        if (urlStr.includes('authorships.institutions.country_code%3ATH')) {
          callOrder.push('th-backfill')
          return new Response(JSON.stringify({ meta: { count: 5 }, results: thBackfillResults }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (urlStr.includes('primary_location.source.country_code%3ATH')) {
          callOrder.push('th-journal')
          return new Response(JSON.stringify({ meta: { count: 2 }, results: thResults }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        callOrder.push('en')
        return new Response(JSON.stringify({ meta: { count: 8 }, results: enResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      } finally {
        inFlight -= 1
      }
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
        sleepImpl: recordSleep,
      },
    )
    await Promise.all(pending)

    expect(res1.status).toBe(200)
    expect(res1.headers.get('Cache-Control')).toBe('public, max-age=86400')
    expect(res1.headers.get('X-Cache')).toBe('MISS')

    // Strictly sequential: never more than 1 in-flight upstream call at a time
    expect(maxInFlight).toBe(1)
    expect(callOrder).toEqual(['en', 'th-journal', 'th-backfill'])
    expect(sleepDurations).toEqual([SEQUENTIAL_GAP_MS, SEQUENTIAL_GAP_MS])

    // Every upstream OpenAlex URL strictly obeys <= 3 boolean operators (0 for EN filter-only, <= 2 for TH)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    const capturedUrls = fetchMock.mock.calls.map((call) => new URL(String(call[0])))

    for (const parsedUrl of capturedUrls) {
      const searchParam = parsedUrl.searchParams.get('search')
      expect(countSearchBooleanOperators(searchParam)).toBeLessThanOrEqual(
        MAX_DAILY_PICKS_BOOLEAN_OPERATORS,
      )
      expect(parsedUrl.searchParams.get('api_key')).toBe(secret)
      expect(parsedUrl.searchParams.get('select')).toBeTruthy()
    }

    // EN pool MUST be filter-only (no search= param, 0 boolean operators) with core forensic ISSNs
    expect(capturedUrls[0].searchParams.has('search')).toBe(false)
    expect(countSearchBooleanOperators(capturedUrls[0].searchParams.get('search'))).toBe(0)
    expect(capturedUrls[0].searchParams.get('filter')).toContain('primary_location.source.issn:')

    // TH journal & TH backfill pools MUST have <= 2 boolean operators
    expect(countSearchBooleanOperators(capturedUrls[1].searchParams.get('search'))).toBeLessThanOrEqual(2)
    expect(countSearchBooleanOperators(capturedUrls[2].searchParams.get('search'))).toBeLessThanOrEqual(2)
    expect(capturedUrls[2].searchParams.get('filter')).toContain('from_publication_date:2021-01-01')

    // Cache key is strictly keyed by Bangkok date and dp-v2 version, NEVER includes secrets
    expect(CACHE_VERSION).toBe('dp-v2')
    expect(keys).toHaveLength(1)
    expect(keys[0]).toBe(buildDailyPicksCacheKeyUrl('2026-12-30'))
    expect(keys[0]).toContain('date=2026-12-30')
    expect(keys[0]).toContain('_cv=dp-v2')
    expect(keys[0]).not.toContain(secret)
    expect(keys[0]).not.toContain('api_key')
    expect(keys[0]).not.toContain('mailto')

    const bodyText = await res1.text()
    expect(bodyText).not.toContain(secret)
    const parsed = JSON.parse(bodyText) as DailyPicksResponse
    expect(parsed.dateISO).toBe('2026-12-30')
    expect(parsed.dateTH).toBe('30 ธ.ค. 2569')
    expect(parsed.source).toBe('live')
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
        sleepImpl: recordSleep,
      },
    )
    expect(res2.status).toBe(200)
    expect(res2.headers.get('X-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('automatically retries once with 1000ms backoff on transient HTTP 429 and serves live 24h response when retry succeeds', async () => {
    const sleepDurations: number[] = []
    const recordSleep = vi.fn(async (ms: number) => {
      sleepDurations.push(ms)
    })

    const enResults = Array.from({ length: 6 }, (_, idx) =>
      makeWork({ id: `W-RETRY-EN-${idx + 1}`, title: `Touch DNA retry test ${idx + 1}` }),
    )
    const thResults = Array.from({ length: 10 }, (_, idx) =>
      makeWork({
        id: `W-RETRY-TH-${idx + 1}`,
        title: `งานวิจัยนิติวิทยาศาสตร์ไทย ${idx + 1}`,
        primary_location: {
          landing_page_url: `https://so02.tci-thaijo.org/index.php/forensic/article/view/${idx + 100}`,
          source: {
            display_name: 'Journal of Criminology and Forensic Science',
            issn_l: '2408-2430',
            issn: ['2408-2430'],
            country_code: 'TH',
          },
        },
      }),
    )

    let enAttempt = 0
    const fetchMock = vi.fn().mockImplementation((inputUrl: RequestInfo | URL) => {
      const urlStr = String(inputUrl)
      if (urlStr.includes('primary_location.source.country_code%3ATH')) {
        return Promise.resolve(
          new Response(JSON.stringify({ meta: { count: 10 }, results: thResults }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      enAttempt += 1
      if (enAttempt === 1) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(
        new Response(JSON.stringify({ meta: { count: 6 }, results: enResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    })

    const res = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks'),
        env: { OPENALEX_API_KEY: 'retry-secret-key' },
        waitUntil: () => undefined,
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: null,
        now: new Date('2026-12-30T08:00:00Z'),
        sleepImpl: recordSleep,
      },
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400')
    expect(sleepDurations).toEqual([RETRY_BACKOFF_MS, SEQUENTIAL_GAP_MS])
    const body = (await res.json()) as DailyPicksResponse
    expect(body.source).toBe('live')
    expect(body.enPapers).toHaveLength(5)
    expect(body.thPapers).toHaveLength(5)
  })

  it('gracefully serves verified fallback pool with source="fallback" and max-age=300 on persistent HTTP 429 without leaking OPENALEX_API_KEY', async () => {
    const { cache, keys } = createMemoryEdgeCache()
    const pending: Promise<unknown>[] = []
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
        waitUntil: (p) => pending.push(p),
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: cache,
        now: new Date('2026-12-30T08:00:00Z'),
        sleepImpl: noopSleep,
      },
    )
    await Promise.all(pending)

    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(res.headers.get('X-Daily-Picks-Source')).toBe('fallback')
    expect(keys).toHaveLength(1)
    expect(keys[0]).not.toContain(secret)

    const text = await res.text()
    expect(text).not.toContain(secret)
    const parsed = JSON.parse(text) as DailyPicksResponse
    expect(parsed.source).toBe('fallback')
    expect(parsed.enPapers).toHaveLength(5)
    expect(parsed.thPapers).toHaveLength(5)
    // Verify fallback picks are real verified papers with valid DOI/ThaiJO URLs
    for (const p of [...parsed.enPapers, ...parsed.thPapers]) {
      expect(p.resolvedUrl).toMatch(/^https:\/\//)
    }
  })

  it('serves live EN picks + verified fallback TH picks with source="fallback" and max-age=300 when only TH fails', async () => {
    const enResults = Array.from({ length: 6 }, (_, idx) =>
      makeWork({ id: `W-PARTIAL-EN-${idx + 1}`, title: `Touch DNA partial live ${idx + 1}` }),
    )
    const fetchMock = vi.fn().mockImplementation((inputUrl: RequestInfo | URL) => {
      const urlStr = String(inputUrl)
      if (urlStr.includes('country_code%3ATH')) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Service Unavailable' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(
        new Response(JSON.stringify({ meta: { count: 6 }, results: enResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    })

    const res = await handleDailyPicks(
      {
        request: new Request('https://forensic.pages.dev/api/daily-picks'),
        env: {},
        waitUntil: () => undefined,
      },
      {
        fetchImpl: fetchMock as unknown as typeof fetch,
        edgeCache: null,
        now: new Date('2026-12-30T08:00:00Z'),
        sleepImpl: noopSleep,
      },
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    const parsed = (await res.json()) as DailyPicksResponse
    expect(parsed.source).toBe('fallback')
    expect(parsed.enPapers).toHaveLength(5)
    expect(parsed.enPapers[0].id).toMatch(/^W-PARTIAL-EN-/)
    expect(parsed.thPapers).toHaveLength(5)
    expect(parsed.thPapers[0].resolvedUrl).toContain('tci-thaijo.org')
  })

  it('serves verified fallback pool integrity (at least 8 EN + 8 TH eligible real papers)', () => {
    expect(DAILY_PICKS_FALLBACK_EN_WORKS.length).toBeGreaterThanOrEqual(8)
    expect(DAILY_PICKS_FALLBACK_TH_WORKS.length).toBeGreaterThanOrEqual(8)
    for (const work of [
      ...DAILY_PICKS_FALLBACK_EN_WORKS,
      ...DAILY_PICKS_FALLBACK_TH_WORKS,
      ...DAILY_PICKS_FALLBACK_TH_BACKFILL_WORKS,
    ]) {
      expect(isEligibleDailyWork(work)).toBe(true)
    }
  })
})

describe('Frontend dailyPicks service caching, localhost-only fallback & non-localhost guard', () => {
  const noopSleep = async () => undefined

  beforeEach(() => {
    clearSessionCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('caches /api/daily-picks by APP_BUILD_ID + Bangkok date and falls back to direct OpenAlex ONLY on localhost', async () => {
    const mockPayload: DailyPicksResponse = {
      dateISO: '2026-12-30',
      dateTH: '30 ธ.ค. 2569',
      enPapers: [],
      thPapers: [],
      source: 'live',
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
      hostname: 'localhost',
      sleepImpl: noopSleep,
    })
    expect(first.fromCache).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const second = await fetchDailyPicks({
      scimagoDataset: null,
      scimagoIndex: MOCK_SCIMAGO_INDEX,
      tciIndex: MOCK_TCI_INDEX,
      now: fixedNow,
      buildId: 'build-1',
      hostname: 'localhost',
      sleepImpl: noopSleep,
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
      hostname: 'localhost',
      sleepImpl: noopSleep,
    })
    expect(nextDay.fromCache).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // Localhost fallback when /api/daily-picks returns HTML (vite preview on localhost)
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
      const parsed = new URL(s)
      expect(countSearchBooleanOperators(parsed.searchParams.get('search'))).toBeLessThanOrEqual(
        MAX_DAILY_PICKS_BOOLEAN_OPERATORS,
      )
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
      hostname: '127.0.0.1',
      sleepImpl: noopSleep,
    })
    expect(fallbackRes.data.enPapers.length).toBeGreaterThan(0)
    expect(fallbackRes.data.dateTH).toBe('30 ธ.ค. 2569')
  })

  it('NEVER silently falls back to unauthenticated api.openalex.org on non-localhost hostnames (e.g. *.pages.dev)', async () => {
    const prodFetch = vi.fn().mockResolvedValue(
      new Response('Not Found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain' },
      }),
    )
    vi.stubGlobal('fetch', prodFetch)

    await expect(
      fetchDailyPicks({
        scimagoDataset: null,
        scimagoIndex: MOCK_SCIMAGO_INDEX,
        tciIndex: MOCK_TCI_INDEX,
        now: new Date('2026-12-30T08:00:00Z'),
        buildId: 'build-prod-1',
        hostname: 'forensic-paper-hub.pages.dev',
        sleepImpl: noopSleep,
      }),
    ).rejects.toThrow()

    expect(prodFetch).toHaveBeenCalledTimes(1)
    expect(String(prodFetch.mock.calls[0][0])).toBe('/api/daily-picks')

    // Same strict block if /api/daily-picks unexpectedly returns text/html on *.pages.dev
    clearSessionCache()
    const htmlFetch = vi.fn().mockResolvedValue(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    vi.stubGlobal('fetch', htmlFetch)

    await expect(
      fetchDailyPicks({
        scimagoDataset: null,
        scimagoIndex: MOCK_SCIMAGO_INDEX,
        tciIndex: MOCK_TCI_INDEX,
        now: new Date('2026-12-30T08:00:00Z'),
        buildId: 'build-prod-2',
        hostname: 'forensic-paper-hub.pages.dev',
        sleepImpl: noopSleep,
      }),
    ).rejects.toThrow()

    expect(htmlFetch).toHaveBeenCalledTimes(1)
    expect(String(htmlFetch.mock.calls[0][0])).toBe('/api/daily-picks')
  })
})
