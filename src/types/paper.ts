export type Quartile = 'Q1' | 'Q2' | 'Q3' | 'Q4'

export type TciTier = 'TCI กลุ่ม 1' | 'TCI กลุ่ม 2'

export type JournalScope = 'all' | 'forensic-only'

export type ArticleTypeFilter = 'all' | 'review' | 'article'

export type YearRangeFilter = '3y' | '5y' | '10y' | 'all'

export type SortOption = 'relevance' | 'cited' | 'newest'

export type CitationFormat = 'apa' | 'vancouver'

export type TciFilterOption = 'all' | TciTier

export type ThaiOpenAlexScope = 'thai-journals' | 'thai-researchers'

export interface ScimagoJournal {
  title: string
  issns: string[]
  issn_l?: string
  quartile: Quartile
  categories: string
  isCoreForensic: boolean
}

export interface ScimagoDataset {
  source: string
  updatedAt: string
  journals: ScimagoJournal[]
}

export interface TciJournal {
  title: string
  issns: string[]
  issn_l?: string
  tier: TciTier
}

export interface TciDataset {
  source: string
  updatedAt: string
  journals: TciJournal[]
}

export interface OpenAlexAuthor {
  display_name?: string | null
}

export interface OpenAlexAuthorship {
  author?: OpenAlexAuthor | null
  institutions?: Array<{
    display_name?: string | null
    country_code?: string | null
  }> | null
}

export interface OpenAlexSource {
  id?: string | null
  display_name?: string | null
  issn_l?: string | null
  issn?: string[] | null
  country_code?: string | null
}

export interface OpenAlexPrimaryLocation {
  landing_page_url?: string | null
  pdf_url?: string | null
  source?: OpenAlexSource | null
}

export interface OpenAlexWork {
  id: string
  doi?: string | null
  title?: string | null
  display_name?: string | null
  publication_year?: number | null
  publication_date?: string | null
  type?: string | null
  is_retracted?: boolean | null
  cited_by_count?: number | null
  open_access?: {
    is_oa?: boolean
    oa_url?: string | null
  } | null
  primary_location?: OpenAlexPrimaryLocation | null
  authorships?: OpenAlexAuthorship[] | null
  abstract_inverted_index?: Record<string, number[]> | null
  topics?: Array<{
    display_name?: string | null
  }> | null
  biblio?: {
    volume?: string | null
    issue?: string | null
    first_page?: string | null
    last_page?: string | null
  } | null
}

export interface OpenAlexResponse {
  meta: {
    count: number
    db_response_time_ms?: number
    page: number
    per_page: number
  }
  results: OpenAlexWork[]
}

export interface PaperItem {
  id: string
  title: string
  authors: string[]
  publicationYear: number | null
  journalName: string
  issns: string[]
  issnL: string | null
  citedByCount: number
  isOpenAccess: boolean
  doi: string | null
  resolvedUrl: string | null
  abstractText: string | null
  scimagoMatch: ScimagoJournal | null
  tciMatch: TciJournal | null
  type: string | null
  biblio?: {
    volume?: string | null
    issue?: string | null
    firstPage?: string | null
    lastPage?: string | null
  }
}

export interface TopicPreset {
  id: string
  number: number
  title: string
  thaiSubtitle: string
  query: string
}

export interface FilterChip {
  id: string
  label: string
  queryTerm: string
}

export interface ThaiTopicGroup {
  id: string
  number: number
  title: string
  thaiSubtitle: string
  keywords: string[]
}

export type ForensicTrackId =
  | 'shedder-status'
  | 'touch-dna'
  | 'latent-visualization'
  | 'direct-pcr-collection'
  | 'transfer-persistence'
  | 'forensic-genetics'

export type ThaiDailyLangBucket = 'th-thaijo' | 'th-other'

export interface DailyPick extends PaperItem {
  publicationDate: string | null
  interestScore: number
  highlightReason: string
  matchedKeyword: string
  trackId: ForensicTrackId
  trackLabel: string
  langBucket?: ThaiDailyLangBucket
  isThaiAffiliatedBackfill?: boolean
}

export type DailyPicksSource = 'static' | 'live' | 'fallback'

export interface DailyPicksResponse {
  dateISO: string
  dateTH: string
  generatedAt?: string
  source?: DailyPicksSource
  enPapers: DailyPick[]
  thPapers: DailyPick[]
}

