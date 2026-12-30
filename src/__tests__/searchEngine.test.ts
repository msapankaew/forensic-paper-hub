import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FORENSIC_DICTIONARY,
  getSmartPairSuggestions,
  searchDictionarySuggestions,
} from '../data/forensicDictionary'
import {
  buildThaiJournalSearchUrl,
  THAI_FORENSIC_JOURNALS,
} from '../data/thaiForensicJournals'
import { attachVersionCheckListeners } from '../hooks/useVersionCheck'
import {
  extractHighlightTerms,
  splitHighlightSegments,
} from '../utils/highlight'
import {
  appendFreeTextTerm,
  applySuggestionToQuery,
  clearRecentSearches,
  extractLastTypingFragment,
  isTermPresentInQuery,
  loadRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
  toggleFreeTextTerm,
} from '../utils/keywords'
import {
  buildInternationalFreeTextQuery,
  buildThaiFreeTextOpenAlexQuery,
  normalizeFreeTextQuery,
} from '../utils/queryBuilder'

describe('Google-style free-text query normalization & OpenAlex query builders', () => {
  it('normalizes spaces, quoted phrases, unbalanced quotes, natural sentences, and Thai+English mixed queries', () => {
    expect(normalizeFreeTextQuery('  shedder   status   glass  ')).toBe(
      'shedder status glass',
    )
    expect(normalizeFreeTextQuery('"touch DNA"   "direct PCR"')).toBe(
      '"touch DNA" "direct PCR"',
    )
    // Stray unmatched double quote is safely removed so OpenAlex never returns HTTP 400
    expect(normalizeFreeTextQuery('"touch DNA" "direct PCR')).toBe(
      '"touch DNA" direct PCR',
    )
    expect(normalizeFreeTextQuery('"touch DNA')).toBe('touch DNA')
    expect(normalizeFreeTextQuery('""   "   "')).toBe('')
    // Smart/curly quotes normalized cleanly
    expect(normalizeFreeTextQuery('“touch DNA” OR “trace DNA”')).toBe(
      '"touch DNA" OR "trace DNA"',
    )
    // Natural-language sentences & Thai+English mixed queries preserved cleanly
    expect(normalizeFreeTextQuery('DNA transfer on glass surface')).toBe(
      'DNA transfer on glass surface',
    )
    expect(
      normalizeFreeTextQuery('การตรวจดีเอ็นเอสัมผัสบนรอยลายนิ้วมือแฝง  "Touch DNA"'),
    ).toBe('การตรวจดีเอ็นเอสัมผัสบนรอยลายนิ้วมือแฝง "Touch DNA"')
  })

  it('builds international free-text OpenAlex query with newest-first default and filters', () => {
    const intl = buildInternationalFreeTextQuery({
      query: '"latent DNA"   "Diamond Dye"',
      articleType: 'review',
      yearRange: '5y',
      sort: 'newest',
      journalScope: 'forensic-only',
      forensicIssns: ['1872-4973', '0379-0738'],
      currentYear: 2026,
    })
    expect(intl.searchQuery).toBe('"latent DNA" "Diamond Dye"')
    expect(intl.sortParam).toBe('publication_date:desc')
    expect(intl.filters).toEqual([
      'type:review',
      'from_publication_date:2021-01-01',
      'primary_location.source.issn:1872-4973|0379-0738',
    ])
    expect(intl.displaySummary).toContain('"latent DNA" "Diamond Dye"')
  })

  it('builds Thai OpenAlex query with primary_location.source.country_code:TH default vs authorships.institutions.country_code:TH', () => {
    const defaultThai = buildThaiFreeTextOpenAlexQuery('ดีเอ็นเอสัมผัส "Touch DNA"')
    expect(defaultThai.scope).toBe('thai-journals')
    expect(defaultThai.filters).toEqual(['primary_location.source.country_code:TH'])
    expect(defaultThai.sortParam).toBe('publication_date:desc')
    expect(defaultThai.searchQuery).toBe('ดีเอ็นเอสัมผัส "Touch DNA"')

    const researcherScope = buildThaiFreeTextOpenAlexQuery(
      'shedder status glass',
      'thai-researchers',
      'cited',
    )
    expect(researcherScope.scope).toBe('thai-researchers')
    expect(researcherScope.filters).toEqual(['authorships.institutions.country_code:TH'])
    expect(researcherScope.sortParam).toBe('cited_by_count:desc')
  })
})

describe('Sample chip smart space-appending & toggle behavior without duplicating terms', () => {
  it('appends terms with a single space, avoids duplicates, and toggles cleanly on second click', () => {
    const first = toggleFreeTextTerm('', 'shedder status')
    expect(first).toBe('shedder status')

    const second = toggleFreeTextTerm(first, 'touch DNA')
    expect(second).toBe('shedder status touch DNA')

    // appendFreeTextTerm never duplicates already-present term
    expect(appendFreeTextTerm(second, 'touch DNA')).toBe('shedder status touch DNA')

    // Tapping an already-present term removes it cleanly
    const toggledOff = toggleFreeTextTerm(second, 'shedder status')
    expect(toggledOff).toBe('touch DNA')

    // Works cleanly with quoted phrases and Thai terms
    expect(isTermPresentInQuery('"touch DNA" glass', 'touch DNA')).toBe(true)
    expect(toggleFreeTextTerm('"touch DNA" glass', 'touch DNA')).toBe('glass')
    expect(isTermPresentInQuery('mtDNA', 'DNA')).toBe(false)

    const thaiCombined = toggleFreeTextTerm('ดีเอ็นเอสัมผัส', 'รอยลายนิ้วมือแฝง')
    expect(thaiCombined).toBe('ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง')
    expect(toggleFreeTextTerm(thaiCombined, 'ดีเอ็นเอสัมผัส')).toBe('รอยลายนิ้วมือแฝง')
  })
})

describe('Offline forensic dictionary last-fragment auto-suggest & smart pairs', () => {
  it('contains >= 80 curated bilingual terms and suggests against last fragment (>= 2 chars)', () => {
    expect(FORENSIC_DICTIONARY.length).toBeGreaterThanOrEqual(80)
    expect(searchDictionarySuggestions('s', 'en')).toHaveLength(0)
    expect(searchDictionarySuggestions('shedder status ', 'en')).toHaveLength(0)

    const enHits = searchDictionarySuggestions('glass shed', 'en')
    expect(enHits.some((e) => e.term === 'shedder status')).toBe(true)

    // Excludes terms already present in query
    const afterPresent = searchDictionarySuggestions('shedder status shed', 'en')
    expect(afterPresent.some((e) => e.term === 'shedder status')).toBe(false)
    expect(afterPresent.some((e) => e.term === 'shedder propensity')).toBe(true)

    // Completes last fragment cleanly (including multi-word tail replacement and quoted fragment)
    expect(extractLastTypingFragment('glass tou').fragment).toBe('tou')
    expect(applySuggestionToQuery('glass tou', 'touch DNA')).toBe('glass touch DNA')
    expect(applySuggestionToQuery('glass touch d', 'touch DNA')).toBe('glass touch DNA')
    expect(applySuggestionToQuery('glass "tou', 'touch DNA')).toBe('glass "touch DNA"')

    const thHits = searchDictionarySuggestions('ดีเอ็นเอ', 'both')
    expect(thHits.some((e) => e.term === 'ดีเอ็นเอสัมผัส')).toBe(true)
  })

  it('returns contextual smart-pair suggestions detected inside free-text EN and TH queries', () => {
    const enPairs = getSmartPairSuggestions('shedder status glass', 'en', 4)
    expect(enPairs.length).toBeGreaterThan(0)
    expect(enPairs.length).toBeLessThanOrEqual(4)
    expect(enPairs).toContain('touch DNA')
    expect(enPairs).not.toContain('glass')

    // Even a spaceless Thai sentence detects embedded forensic terms for smart pairs
    const thPairs = getSmartPairSuggestions(
      'การตรวจดีเอ็นเอสัมผัสบนรอยลายนิ้วมือแฝง',
      'th',
      4,
    )
    expect(thPairs.length).toBeGreaterThan(0)
    expect(thPairs.some((p) => p === 'Touch DNA' || p === 'ดีเอ็นเอแฝง')).toBe(true)
  })
})

describe('extractHighlightTerms & HighlightText regex-escaping safety', () => {
  it('parses quoted phrases and space-separated tokens (>= 2 chars) while ignoring AND/OR/NOT', () => {
    expect(extractHighlightTerms('"touch DNA" OR "direct PCR" AND glass NOT a')).toEqual([
      'direct PCR',
      'touch DNA',
      'glass',
    ])
    expect(extractHighlightTerms('ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง STR')).toEqual([
      'รอยลายนิ้วมือแฝง',
      'ดีเอ็นเอสัมผัส',
      'STR',
    ])
  })

  it('safely highlights terms containing special regex characters without throwing', () => {
    const terms = extractHighlightTerms('(STR) C++ [DNA] recovery?')
    const segments = splitHighlightSegments(
      'Analysis of (STR) markers with C++ tools and [DNA] recovery?',
      terms,
    )
    const highlighted = segments.filter((s) => s.highlighted).map((s) => s.text)
    expect(highlighted).toEqual(['(STR)', 'C++', '[DNA]', 'recovery?'])
    expect(segments.map((s) => s.text).join('')).toBe(
      'Analysis of (STR) markers with C++ tools and [DNA] recovery?',
    )
  })
})

describe('Direct ThaiJO OJS search URL builder', () => {
  it('returns homepage on empty query and native OJS /search/search?query= for all 6 portals when query is provided', () => {
    const portals = THAI_FORENSIC_JOURNALS.filter((j) => j.linkType === 'portal')
    expect(portals).toHaveLength(6)

    for (const portal of portals) {
      // Empty query -> journal homepage
      const homeUrl = buildThaiJournalSearchUrl(portal, '')
      expect(homeUrl).toBe(portal.url)

      // Non-empty Thai query -> native OJS /search/search?query=
      const thSearchUrl = buildThaiJournalSearchUrl(portal, 'ดีเอ็นเอ')
      expect(thSearchUrl).toBe(
        `${portal.url}/search/search?query=${encodeURIComponent('ดีเอ็นเอ')}`,
      )

      // Non-empty English/quoted query -> normalized + encoded
      const enSearchUrl = buildThaiJournalSearchUrl(portal, '  "touch DNA"  glass ')
      expect(enSearchUrl).toBe(
        `${portal.url}/search/search?query=${encodeURIComponent('"touch DNA" glass')}`,
      )
    }

    // Rejects unsafe non-http(s) journal URLs strictly
    const unsafeResult = buildThaiJournalSearchUrl(
      {
        id: 'bad',
        thaiTitle: 'Bad',
        englishTitle: 'Bad',
        publisher: 'Bad',
        focusNote: 'Bad',
        url: 'javascript:alert(1)',
        linkType: 'portal',
      },
      'DNA',
    )
    expect(unsafeResult).toBeNull()
  })
})

describe('Recent searches localStorage persistence (free-text)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    clearRecentSearches('en')
    clearRecentSearches('th')
  })

  it('stores up to 5 deduplicated free-text queries and supports remove/clear', () => {
    for (let i = 1; i <= 6; i += 1) {
      saveRecentSearch('en', `shedder status query-${i}`, 1000 + i)
    }
    const loaded = loadRecentSearches('en')
    expect(loaded).toHaveLength(5)
    expect(loaded[0].query).toBe('shedder status query-6')

    // Stored payload under v3 must be a strict array of non-empty strings
    const rawStored = JSON.parse(
      window.localStorage.getItem('fph_recent_searches_v3:en') ?? '[]',
    ) as unknown[]
    expect(rawStored.every((item) => typeof item === 'string' && item.trim().length > 0)).toBe(
      true,
    )

    const afterRemove = removeRecentSearch('en', loaded[0].id)
    expect(afterRemove).toHaveLength(4)
  })

  it('never crashes on legacy 21af8da tag-object entries or corrupted localStorage and sanitizes cleanly', () => {
    const legacyTagObjects = JSON.stringify([
      { tags: ['shedder'], operator: 'AND' },
      {
        id: 'legacy-1',
        tags: [{ text: 'touch DNA', exclude: false }],
        operator: 'AND',
        timestamp: 123456,
      },
    ])

    // Seed legacy v1, v2, and even corrupted v3 keys
    window.localStorage.setItem('fph_recent_searches_v1:en', legacyTagObjects)
    window.localStorage.setItem('fph_recent_searches_v2:en', legacyTagObjects)
    window.localStorage.setItem(
      'fph_recent_searches_v3:en',
      JSON.stringify([
        { tags: ['shedder'], operator: 'AND' },
        null,
        42,
        '   ',
        'valid existing query',
      ]),
    )

    const loaded = loadRecentSearches('en')
    expect(loaded.map((e) => e.query)).toEqual(['valid existing query'])

    const saved = saveRecentSearch('en', 'shedder custom test', 2000)
    expect(saved.map((e) => e.query)).toEqual([
      'shedder custom test',
      'valid existing query',
    ])

    // Legacy v1/v2 keys purged after save; v3 holds strictly clean strings
    expect(window.localStorage.getItem('fph_recent_searches_v1:en')).toBeNull()
    expect(window.localStorage.getItem('fph_recent_searches_v2:en')).toBeNull()
    expect(JSON.parse(window.localStorage.getItem('fph_recent_searches_v3:en') ?? '[]')).toEqual([
      'shedder custom test',
      'valid existing query',
    ])

    // Corrupted non-JSON value on Thai tab also recovers without throwing
    window.localStorage.setItem('fph_recent_searches_v3:th', '{not-valid-json')
    expect(loadRecentSearches('th')).toEqual([])
    const savedTh = saveRecentSearch('th', 'การตรวจคราบเลือด', 3000)
    expect(savedTh.map((e) => e.query)).toEqual(['การตรวจคราบเลือด'])
  })

  it('never throws if localStorage throws QuotaExceededError or SecurityError', () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    expect(() => loadRecentSearches('en')).not.toThrow()
    expect(loadRecentSearches('en')).toEqual([])
    expect(() => saveRecentSearch('en', 'custom forensic query')).not.toThrow()
    expect(saveRecentSearch('en', 'custom forensic query').map((e) => e.query)).toEqual([
      'custom forensic query',
    ])

    getSpy.mockRestore()
    setSpy.mockRestore()
  })
})

describe('useVersionCheck listeners (pageshow persisted + window focus + 60s throttle)', () => {
  it('triggers update check on persisted pageshow and throttled window focus', async () => {
    let now = 100_000
    const onUpdate = vi.fn()
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ buildId: '20261230-newer' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const cleanup = attachVersionCheckListeners({
      currentBuildId: '20261229-current',
      onUpdateAvailable: onUpdate,
      fetchImpl: fetchMock as unknown as typeof fetch,
      nowFn: () => now,
      throttleMs: 60_000,
    })

    // Non-persisted pageshow should NOT trigger
    const nonPersisted = new Event('pageshow') as PageTransitionEvent
    Object.defineProperty(nonPersisted, 'persisted', { value: false })
    window.dispatchEvent(nonPersisted)
    await Promise.resolve()
    expect(fetchMock).toHaveBeenCalledTimes(0)

    // Persisted pageshow (bfcache restore) MUST trigger
    const persisted = new Event('pageshow') as PageTransitionEvent
    Object.defineProperty(persisted, 'persisted', { value: true })
    window.dispatchEvent(persisted)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Immediate window focus within 60s MUST be throttled
    now += 10_000
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Window focus after 60s triggers again
    now += 65_000
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

    cleanup()
  })
})
