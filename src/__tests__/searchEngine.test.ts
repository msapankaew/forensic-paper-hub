import { beforeEach, describe, expect, it, vi } from 'vitest'
import { splitHighlightSegments } from '../utils/highlight'
import {
  FORENSIC_DICTIONARY,
  getSmartPairSuggestions,
  searchDictionarySuggestions,
} from '../data/forensicDictionary'
import { attachVersionCheckListeners } from '../hooks/useVersionCheck'
import {
  clearRecentSearches,
  loadRecentSearches,
  mergeTagsWithPendingInput,
  parseRawKeywordToken,
  removeRecentSearch,
  saveRecentSearch,
  togglePositiveTag,
} from '../utils/keywords'
import {
  buildExternalEngineQuery,
  buildInternationalMultiQuery,
  buildMultiKeywordBoolean,
  buildThaiMultiOpenAlexQuery,
} from '../utils/queryBuilder'

describe('Multi-keyword parsing, AND/OR/NOT Boolean builder & exclude-only guard', () => {
  it('parses positive and -exclude tokens and merges pending comma-separated input', () => {
    expect(parseRawKeywordToken('shedder status')).toEqual({
      text: 'shedder status',
      exclude: false,
    })
    expect(parseRawKeywordToken('-wildlife')).toEqual({
      text: 'wildlife',
      exclude: true,
    })
    expect(parseRawKeywordToken('-')).toBeNull()

    const merged = mergeTagsWithPendingInput(
      [{ text: 'shedder status', exclude: false }],
      'glass, -plant',
    )
    expect(merged).toEqual([
      { text: 'shedder status', exclude: false },
      { text: 'glass', exclude: false },
      { text: 'plant', exclude: true },
    ])

    // Clicking starter chip appends without overwriting existing tags, and toggles cleanly
    const appended = togglePositiveTag(merged, 'direct PCR')
    expect(appended).toHaveLength(4)
    const toggledOff = togglePositiveTag(appended, 'direct PCR')
    expect(toggledOff).toHaveLength(3)
  })

  it('builds AND, OR, and NOT Boolean queries accurately', () => {
    const andWithExclude = buildMultiKeywordBoolean(
      [
        { text: 'shedder status', exclude: false },
        { text: 'glass', exclude: false },
        { text: 'wildlife', exclude: true },
      ],
      'AND',
    )
    expect(andWithExclude.isExcludeOnly).toBe(false)
    expect(andWithExclude.query).toBe('("shedder status" AND glass) NOT wildlife')

    const orMixed = buildMultiKeywordBoolean(
      [
        { text: 'ดีเอ็นเอสัมผัส', exclude: false },
        { text: 'Touch DNA', exclude: false },
      ],
      'OR',
    )
    expect(orMixed.query).toBe('ดีเอ็นเอสัมผัส OR "Touch DNA"')

    const thOpenAlex = buildThaiMultiOpenAlexQuery(
      [
        { text: 'ดีเอ็นเอแฝง', exclude: false },
        { text: 'Touch DNA', exclude: false },
        { text: 'plant', exclude: true },
      ],
      'OR',
    )
    expect(thOpenAlex.filters).toEqual(['authorships.institutions.country_code:TH'])
    expect(thOpenAlex.sortParam).toBe('publication_date:desc')
    expect(thOpenAlex.searchQuery).toBe('(ดีเอ็นเอแฝง OR "Touch DNA") NOT plant')

    const intl = buildInternationalMultiQuery({
      tags: [
        { text: 'latent DNA', exclude: false },
        { text: 'Diamond Dye', exclude: false },
      ],
      operator: 'AND',
      articleType: 'review',
      yearRange: '5y',
      sort: 'newest',
      journalScope: 'all',
      currentYear: 2026,
    })
    expect(intl.searchQuery).toBe('"latent DNA" AND "Diamond Dye"')
    expect(intl.sortParam).toBe('publication_date:desc')
    expect(intl.filters).toEqual(['type:review', 'from_publication_date:2021-01-01'])
  })

  it('guards against exclude-only queries and formats external Thai engine queries properly', () => {
    const excludeOnly = buildMultiKeywordBoolean(
      [{ text: 'plant', exclude: true }],
      'AND',
    )
    expect(excludeOnly.isExcludeOnly).toBe(true)
    expect(excludeOnly.query).toBe('')

    expect(
      buildExternalEngineQuery(
        [
          { text: 'ดีเอ็นเอสัมผัส', exclude: false },
          { text: 'Touch DNA', exclude: false },
          { text: 'wildlife', exclude: true },
        ],
        'OR',
      ),
    ).toBe('ดีเอ็นเอสัมผัส OR "Touch DNA" -wildlife')

    expect(
      buildExternalEngineQuery(
        [
          { text: 'ดีเอ็นเอสัมผัส', exclude: false },
          { text: 'รอยลายนิ้วมือแฝง', exclude: false },
        ],
        'AND',
      ),
    ).toBe('ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง')
  })
})

describe('Offline forensic dictionary auto-suggest & smart pairs', () => {
  it('contains >= 80 curated bilingual terms and suggests matches offline for >= 2 chars', () => {
    expect(FORENSIC_DICTIONARY.length).toBeGreaterThanOrEqual(80)
    expect(searchDictionarySuggestions('s', [], 'en')).toHaveLength(0)

    const enHits = searchDictionarySuggestions('shed', [], 'en')
    expect(enHits.some((e) => e.term === 'shedder status')).toBe(true)

    // Excludes already-added tags and handles `-` exclude prefix
    const afterAdded = searchDictionarySuggestions('-shed', ['shedder status'], 'en')
    expect(afterAdded.some((e) => e.term === 'shedder status')).toBe(false)
    expect(afterAdded.some((e) => e.term === 'shedder propensity')).toBe(true)

    const thHits = searchDictionarySuggestions('ดีเอ็นเอ', [], 'both')
    expect(thHits.some((e) => e.term === 'ดีเอ็นเอสัมผัส')).toBe(true)
  })

  it('returns contextual smart-pair suggestions for EN and TH tags', () => {
    const enPairs = getSmartPairSuggestions(['shedder status'], ['shedder status'], 'en', 4)
    expect(enPairs.length).toBeGreaterThan(0)
    expect(enPairs).toContain('touch DNA')

    const thPairs = getSmartPairSuggestions(['ดีเอ็นเอสัมผัส'], ['ดีเอ็นเอสัมผัส'], 'th', 4)
    expect(thPairs.length).toBeGreaterThan(0)
    expect(thPairs.some((p) => p === 'Touch DNA' || p === 'รอยลายนิ้วมือแฝง')).toBe(true)
  })
})

describe('HighlightText regex-escaping safety', () => {
  it('safely highlights terms containing special regex characters without throwing', () => {
    const segments = splitHighlightSegments(
      'Analysis of (STR) markers with C++ tools and [DNA] recovery?',
      ['(STR)', 'C++', '[DNA]', 'recovery?'],
    )
    const highlighted = segments.filter((s) => s.highlighted).map((s) => s.text)
    expect(highlighted).toEqual(['(STR)', 'C++', '[DNA]', 'recovery?'])
    expect(segments.map((s) => s.text).join('')).toBe(
      'Analysis of (STR) markers with C++ tools and [DNA] recovery?',
    )
  })
})

describe('Recent searches localStorage persistence', () => {
  beforeEach(() => {
    clearRecentSearches('en')
    clearRecentSearches('th')
  })

  it('stores up to 5 deduplicated searches and supports remove/clear', () => {
    for (let i = 1; i <= 6; i += 1) {
      saveRecentSearch('en', [{ text: `term-${i}`, exclude: false }], 'AND', 1000 + i)
    }
    const loaded = loadRecentSearches('en')
    expect(loaded).toHaveLength(5)
    expect(loaded[0].tags[0].text).toBe('term-6')

    const afterRemove = removeRecentSearch('en', loaded[0].id)
    expect(afterRemove).toHaveLength(4)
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
