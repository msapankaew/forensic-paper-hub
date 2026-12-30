import { describe, expect, it } from 'vitest'
import { TOPIC_PRESETS } from '../data/presets'
import { THAI_FORENSIC_JOURNALS } from '../data/thaiForensicJournals'
import type { PaperItem, Quartile, ScimagoDataset, TciDataset } from '../types/paper'
import { MISSING_ABSTRACT_NOTE, reconstructAbstract } from '../utils/abstract'
import {
  formatAuthorsShort,
  formatCitationAPA,
  formatCitationVancouver,
} from '../utils/citation'
import {
  buildScimagoIndex,
  buildTciIndex,
  collectForensicFilterIssns,
  filterPapersByQuartile,
  filterPapersByTciTier,
  formatIssnHyphenated,
  matchScimagoJournal,
  matchTciJournal,
  normalizeIssn,
} from '../utils/issn'
import { buildInternationalQuery, buildThaiOpenAlexQuery } from '../utils/queryBuilder'
import {
  buildThaiQuickLaunchUrls,
  resolvePaperUrl,
  sanitizeExternalUrl,
} from '../utils/url'

describe('reconstructAbstract', () => {
  it('reconstructs normal abstract_inverted_index text', () => {
    const inverted = {
      Touch: [0],
      DNA: [1],
      shedder: [2],
      status: [3],
      study: [4],
    }
    expect(reconstructAbstract(inverted)).toBe('Touch DNA shedder status study')
  })

  it('handles multi-position repeated words accurately', () => {
    const inverted = {
      DNA: [0, 4, 7],
      from: [1],
      touch: [2],
      and: [3],
      trace: [5],
      forensic: [6],
      'samples.': [8],
    }
    expect(reconstructAbstract(inverted)).toBe(
      'DNA from touch and DNA trace forensic DNA samples.',
    )
  })

  it('returns null for null, undefined, or empty objects so fallback Thai note applies', () => {
    expect(reconstructAbstract(null)).toBeNull()
    expect(reconstructAbstract(undefined)).toBeNull()
    expect(reconstructAbstract({})).toBeNull()
    expect(reconstructAbstract({ empty: [] })).toBeNull()
    expect(MISSING_ABSTRACT_NOTE).toContain('วารสารต้นทางไม่ได้เปิดเผยบทคัดย่อ')
  })
})

describe('ISSN normalization, SCImago Q1-Q4 & TCI lookup, and filtering', () => {
  const mockScimago: ScimagoDataset = {
    source: 'Test SCImago',
    updatedAt: '2026-12',
    journals: [
      {
        title: 'Forensic Science International: Genetics',
        issns: ['18724973', '18780326'],
        quartile: 'Q1',
        categories: 'Genetics; Pathology and Forensic Medicine',
        isCoreForensic: true,
      },
      {
        title: 'Australian Journal of Forensic Sciences',
        issns: ['00450618', '1834562X'],
        quartile: 'Q2',
        categories: 'Pathology and Forensic Medicine',
        isCoreForensic: true,
      },
      {
        title: 'American Journal of Forensic Medicine and Pathology',
        issns: ['01957910', '1533404X'],
        quartile: 'Q3',
        categories: 'Pathology and Forensic Medicine',
        isCoreForensic: true,
      },
      {
        title: 'Romanian Journal of Legal Medicine',
        issns: ['12218618'],
        quartile: 'Q4',
        categories: 'Pathology and Forensic Medicine',
        isCoreForensic: true,
      },
    ],
  }

  const mockTci: TciDataset = {
    source: 'Test TCI',
    updatedAt: '2026-12',
    journals: [
      {
        title: 'ScienceAsia',
        issns: ['15131874'],
        tier: 'TCI กลุ่ม 1',
      },
      {
        title: 'Thai Journal of Forensic Science',
        issns: ['19065582'],
        tier: 'TCI กลุ่ม 2',
      },
    ],
  }

  it('normalizes hyphenated, plain, whitespace, and lowercase x ISSNs', () => {
    expect(normalizeIssn('1872-4973')).toBe('18724973')
    expect(normalizeIssn('1834-562x')).toBe('1834562X')
    expect(normalizeIssn(' 1547 769x ')).toBe('1547769X')
    expect(normalizeIssn('invalid-issn')).toBeNull()
    expect(normalizeIssn('')).toBeNull()
    expect(formatIssnHyphenated('1834562x')).toBe('1834-562X')
  })

  it('matches SCImago and TCI journals across both issn array and issn_l', () => {
    const scimagoIndex = buildScimagoIndex(mockScimago)
    const tciIndex = buildTciIndex(mockTci)

    expect(matchScimagoJournal(['1834-562x'], null, scimagoIndex)?.quartile).toBe('Q2')
    expect(matchScimagoJournal([], '1872-4973', scimagoIndex)?.quartile).toBe('Q1')
    expect(matchScimagoJournal(['9999-9999'], '1221-8618', scimagoIndex)?.quartile).toBe('Q4')
    expect(matchScimagoJournal(['9999-9999'], null, scimagoIndex)).toBeNull()

    expect(matchTciJournal(['1513-1874'], null, tciIndex)?.tier).toBe('TCI กลุ่ม 1')
    expect(matchTciJournal([], '1906-5582', tciIndex)?.tier).toBe('TCI กลุ่ม 2')
  })

  it('filters papers accurately by Q1-Q4 checkboxes, unranked option, and TCI tier', () => {
    const basePaper = (
      id: string,
      quartile: Quartile | null,
      tciTier: 'TCI กลุ่ม 1' | 'TCI กลุ่ม 2' | null = null,
    ): PaperItem => ({
      id,
      title: `Paper ${id}`,
      authors: ['Jane Doe'],
      publicationYear: 2025,
      journalName: 'Test Journal',
      issns: [],
      issnL: null,
      citedByCount: 5,
      isOpenAccess: false,
      doi: null,
      resolvedUrl: 'https://doi.org/10.1000/test',
      abstractText: null,
      scimagoMatch: quartile
        ? {
            title: 'Test Journal',
            issns: ['18724973'],
            quartile,
            categories: 'Forensic',
            isCoreForensic: true,
          }
        : null,
      tciMatch: tciTier
        ? { title: 'Thai Journal', issns: ['15131874'], tier: tciTier }
        : null,
      type: 'article',
    })

    const papers = [
      basePaper('1', 'Q1', 'TCI กลุ่ม 1'),
      basePaper('2', 'Q2', 'TCI กลุ่ม 2'),
      basePaper('3', 'Q3'),
      basePaper('4', 'Q4'),
      basePaper('5', null),
    ]

    expect(
      filterPapersByQuartile(papers, new Set<Quartile>(['Q1', 'Q3']), false).map((p) => p.id),
    ).toEqual(['1', '3'])

    expect(
      filterPapersByQuartile(papers, new Set<Quartile>(['Q2']), true).map((p) => p.id),
    ).toEqual(['2', '5'])

    expect(filterPapersByTciTier(papers, 'TCI กลุ่ม 1').map((p) => p.id)).toEqual(['1'])
    expect(filterPapersByTciTier(papers, 'TCI กลุ่ม 2').map((p) => p.id)).toEqual(['2'])
    expect(filterPapersByTciTier(papers, 'all')).toHaveLength(5)

    const coreIssns = collectForensicFilterIssns(mockScimago, new Set<Quartile>(['Q1', 'Q4']))
    expect(coreIssns).toContain('1872-4973')
    expect(coreIssns).toContain('1221-8618')
    expect(coreIssns).not.toContain('0045-0618')

    // Large dataset (>40 ISSNs, mixed core/non-core) must cap filter ISSNs at 40 while indexing all journals
    const largeDataset: ScimagoDataset = {
      source: 'Large Test SCImago',
      updatedAt: '2026-12',
      journals: Array.from({ length: 60 }, (_, idx) => ({
        title: `Journal ${idx + 1}`,
        issns: [String(10000000 + idx)],
        issn_l: String(10000000 + idx),
        quartile: (['Q1', 'Q2', 'Q3', 'Q4'] as const)[idx % 4],
        categories: idx < 50 ? 'Forensic Medicine' : 'General Science',
        isCoreForensic: idx < 50,
      })),
    }
    const capped = collectForensicFilterIssns(
      largeDataset,
      new Set<Quartile>(['Q1', 'Q2', 'Q3', 'Q4']),
    )
    expect(capped).toHaveLength(40)
    const fullIndex = buildScimagoIndex(largeDataset)
    expect(fullIndex.size).toBe(60)
  })

  it('includes every Q1, Q2, Q3, and Q4 core journal via canonical issn_l when 36 core journals each have 2 ISSNs', () => {
    // 36 core journals ordered Q1 -> Q2 -> Q3 -> Q4 (9 per quartile), 2 ISSNs each = 72 total ISSNs
    const quartiles: Quartile[] = ['Q1', 'Q2', 'Q3', 'Q4']
    const journals = quartiles.flatMap((q, qIdx) =>
      Array.from({ length: 9 }, (_, jIdx) => {
        const baseNum = 20000000 + qIdx * 100 + jIdx * 2
        const primary = String(baseNum)
        const secondary = String(baseNum + 1)
        return {
          title: `Core ${q} Journal ${jIdx + 1}`,
          issn_l: primary,
          issns: [primary, secondary],
          quartile: q,
          categories: 'Pathology and Forensic Medicine',
          isCoreForensic: true,
        }
      }),
    )

    const dataset: ScimagoDataset = {
      source: 'Ordered Q1-Q4 Core Dataset',
      updatedAt: '2026-12',
      journals,
    }

    const selected = collectForensicFilterIssns(
      dataset,
      new Set<Quartile>(['Q1', 'Q2', 'Q3', 'Q4']),
    )

    // Still strictly capped at 40 ISSNs (36 canonical issn_l + 4 secondary ISSNs)
    expect(selected).toHaveLength(40)

    // Every single one of the 36 core journals across Q1, Q2, Q3, and Q4 MUST be present via its canonical issn_l
    const selectedSet = new Set(selected)
    for (const j of journals) {
      const expectedHyphenated = formatIssnHyphenated(j.issn_l!)
      expect(selectedSet.has(expectedHyphenated!)).toBe(true)
    }
  })
})

describe('Boolean query builder', () => {
  it('combines topic presets, free text, substrate chips, method chips, year range, and article type', () => {
    const built = buildInternationalQuery({
      presetId: TOPIC_PRESETS[0].id,
      freeText: 'hand washing',
      selectedSubstrates: ['glass', 'fabric-cotton'],
      selectedMethods: ['fluorescent-staining', 'direct-pcr'],
      articleType: 'review',
      yearRange: '5y',
      sort: 'cited',
      journalScope: 'forensic-only',
      forensicIssns: ['1872-4973', '0379-0738'],
      currentYear: 2026,
    })

    expect(built.searchQuery).toContain('"shedder status"')
    expect(built.searchQuery).toContain('(hand washing)')
    expect(built.searchQuery).toContain('"glass"')
    expect(built.searchQuery).toContain('("fabric" OR "cotton" OR "textile")')
    expect(built.searchQuery).toContain('"direct PCR"')
    expect(built.filters).toContain('type:review')
    expect(built.filters).toContain('from_publication_date:2021-01-01')
    expect(built.filters).toContain('primary_location.source.issn:1872-4973|0379-0738')
    expect(built.sortParam).toBe('cited_by_count:desc')
  })

  it('builds clean article filter and fallback sort when search is empty', () => {
    const built = buildInternationalQuery({
      presetId: null,
      freeText: '',
      selectedSubstrates: [],
      selectedMethods: [],
      articleType: 'article',
      yearRange: '3y',
      sort: 'relevance',
      journalScope: 'all',
      currentYear: 2026,
    })

    expect(built.searchQuery).toBe('')
    expect(built.filters).toEqual(['type:article', 'from_publication_date:2023-01-01'])
    expect(built.sortParam).toBe('cited_by_count:desc')
  })

  it('builds OpenAlex TH query with country_code:TH filter and newest-first default sort', () => {
    const th = buildThaiOpenAlexQuery('shedder')
    expect(th.filters).toEqual(['authorships.institutions.country_code:TH'])
    expect(th.searchQuery).toContain('(shedder) AND')
    expect(th.sortParam).toBe('publication_date:desc')

    const thCited = buildThaiOpenAlexQuery('shedder', 'cited')
    expect(thCited.sortParam).toBe('cited_by_count:desc')

    const intlNewest = buildInternationalQuery({
      presetId: TOPIC_PRESETS[0].id,
      freeText: '',
      selectedSubstrates: [],
      selectedMethods: [],
      articleType: 'all',
      yearRange: 'all',
      sort: 'newest',
      journalScope: 'all',
    })
    expect(intlNewest.sortParam).toBe('publication_date:desc')
  })
})

describe('URL sanitizer, Thai quick-launch URLs & ThaiJO Forensic Directory', () => {
  it('validates all curated ThaiJO forensic directory URLs are safe https links', () => {
    expect(THAI_FORENSIC_JOURNALS.length).toBeGreaterThanOrEqual(5)
    for (const entry of THAI_FORENSIC_JOURNALS) {
      const safe = sanitizeExternalUrl(entry.url)
      expect(safe).not.toBeNull()
      expect(safe?.startsWith('https://')).toBe(true)
    }
  })
  it('blocks javascript:, data:, vbscript:, file:, and malformed URLs', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeExternalUrl('JAVASCRIPT:alert(document.cookie)')).toBeNull()
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(sanitizeExternalUrl('vbscript:msgbox(1)')).toBeNull()
    expect(sanitizeExternalUrl('file:///etc/passwd')).toBeNull()
    expect(sanitizeExternalUrl('not a valid url')).toBeNull()
    expect(sanitizeExternalUrl('https://example.com/\nfoo')).toBeNull()
  })

  it('allows valid https/http URLs, resolves raw DOIs, and prefers direct ThaiJO landing URLs', () => {
    expect(sanitizeExternalUrl('https://doi.org/10.1016/j.fsigen.2024.103001')).toBe(
      'https://doi.org/10.1016/j.fsigen.2024.103001',
    )
    expect(resolvePaperUrl('10.1016/j.fsigen.2024.103001', null)).toBe(
      'https://doi.org/10.1016/j.fsigen.2024.103001',
    )
    expect(
      resolvePaperUrl('javascript:alert(1)', 'https://sciencedirect.com/article/123'),
    ).toBe('https://sciencedirect.com/article/123')
    expect(
      resolvePaperUrl(
        'https://doi.org/10.14456/jcfs.2025.1',
        'https://so02.tci-thaijo.org/index.php/forensic/article/view/265432',
      ),
    ).toBe('https://so02.tci-thaijo.org/index.php/forensic/article/view/265432')
  })

  it('builds valid safe URLs for direct ThaiJO search, ThaiLIS, and Google Scholar TH', () => {
    const links = buildThaiQuickLaunchUrls('ดีเอ็นเอสัมผัส')
    expect(links.thaijoSearch).toContain('https://www.tci-thaijo.org/articles?q=')
    expect(links.thaijoSearch).toContain('tci-thaijo.org')
    expect(links.thailisSearch).toContain('tdc.thailis.or.th')
    expect(links.thailisPortal).toBe('https://tdc.thailis.or.th/tdc/basic.php')
    expect(links.googleScholarTh).toContain('https://scholar.google.com/scholar?hl=th&q=')
  })
})

describe('Citation generator (APA 7th & Vancouver)', () => {
  const makePaper = (authors: string[]): PaperItem => ({
    id: 'W1',
    title: 'Evaluating shedder status using fluorescent nucleic acid dye',
    authors,
    publicationYear: 2024,
    journalName: 'Forensic Science International: Genetics',
    issns: ['18724973'],
    issnL: '18724973',
    citedByCount: 42,
    isOpenAccess: true,
    doi: 'https://doi.org/10.1016/j.fsigen.2024.103001',
    resolvedUrl: 'https://doi.org/10.1016/j.fsigen.2024.103001',
    abstractText: 'Sample abstract.',
    scimagoMatch: null,
    tciMatch: null,
    type: 'article',
    biblio: { volume: '70', issue: '2', firstPage: '101', lastPage: '110' },
  })

  it('formats 0 authors cleanly in APA and Vancouver', () => {
    const p = makePaper([])
    expect(formatAuthorsShort(p.authors)).toBe('Unknown author')
    expect(formatCitationAPA(p)).toContain('Unknown Author. (2024).')
    expect(formatCitationVancouver(p)).toContain('Unknown Author. Evaluating shedder status')
  })

  it('formats 1 author cleanly', () => {
    const p = makePaper(['Adrian Linacre'])
    expect(formatAuthorsShort(p.authors)).toBe('Adrian Linacre')
    expect(formatCitationAPA(p)).toContain('Linacre, A. (2024).')
    expect(formatCitationVancouver(p)).toContain('Linacre A. Evaluating shedder status')
    expect(formatCitationVancouver(p)).toContain('doi:10.1016/j.fsigen.2024.103001.')
  })

  it('formats 2 authors cleanly', () => {
    const p = makePaper(['Jane Smith', 'Somchai Chaiyaporn'])
    expect(formatCitationAPA(p)).toContain('Smith, J., & Chaiyaporn, S. (2024).')
    expect(formatCitationVancouver(p)).toContain('Smith J, Chaiyaporn S.')
  })

  it('formats >3 authors and >6 authors cleanly with et al. truncation', () => {
    const manyAuthors = [
      'Alice Brown',
      'Bob Carter',
      'Carol Davis',
      'David Evans',
      'Eve Foster',
      'Frank Green',
      'Grace Hall',
    ]
    const p = makePaper(manyAuthors)
    expect(formatAuthorsShort(p.authors)).toBe('Alice Brown, Bob Carter, Carol Davis et al.')
    expect(formatCitationAPA(p)).toContain('& Hall, G. (2024).')
    expect(formatCitationVancouver(p)).toContain('Green F, et al.')
    expect(formatCitationVancouver(p)).not.toContain('Hall G')
  })
})
