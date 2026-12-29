import { METHOD_CHIPS, SUBSTRATE_CHIPS, TOPIC_PRESETS } from '../data/presets'
import type {
  ArticleTypeFilter,
  JournalScope,
  SortOption,
  YearRangeFilter,
} from '../types/paper'

export interface InternationalQueryParams {
  presetId: string | null
  freeText: string
  selectedSubstrates: string[]
  selectedMethods: string[]
  articleType: ArticleTypeFilter
  yearRange: YearRangeFilter
  sort: SortOption
  journalScope: JournalScope
  forensicIssns?: string[]
  currentYear?: number
}

export interface BuiltOpenAlexQuery {
  searchQuery: string
  filters: string[]
  sortParam: string
  displaySummary: string
}

export function getFromPublicationDate(
  yearRange: YearRangeFilter,
  currentYear: number = new Date().getFullYear(),
): string | null {
  if (yearRange === 'all') {
    return null
  }
  const yearsBack = yearRange === '3y' ? 3 : yearRange === '5y' ? 5 : 10
  const startYear = Math.max(1900, currentYear - yearsBack)
  return `${startYear}-01-01`
}

export function mapSortOption(sort: SortOption, hasSearchQuery: boolean): string {
  if (sort === 'cited') {
    return 'cited_by_count:desc'
  }
  if (sort === 'newest') {
    return 'publication_date:desc'
  }
  // OpenAlex rejects relevance_score:desc when there is no search parameter
  return hasSearchQuery ? 'relevance_score:desc' : 'cited_by_count:desc'
}

export function buildInternationalQuery(
  params: InternationalQueryParams,
): BuiltOpenAlexQuery {
  const parts: string[] = []

  if (params.presetId) {
    const preset = TOPIC_PRESETS.find((p) => p.id === params.presetId)
    if (preset) {
      parts.push(`(${preset.query})`)
    }
  }

  const trimmedFreeText = params.freeText.trim()
  if (trimmedFreeText) {
    const needsWrap =
      /\s/.test(trimmedFreeText) &&
      !trimmedFreeText.startsWith('(') &&
      !/\b(AND|OR|NOT)\b/.test(trimmedFreeText)
    parts.push(needsWrap ? `(${trimmedFreeText})` : trimmedFreeText)
  }

  for (const substrateId of params.selectedSubstrates) {
    const chip = SUBSTRATE_CHIPS.find((c) => c.id === substrateId)
    if (chip) {
      parts.push(chip.queryTerm)
    }
  }

  for (const methodId of params.selectedMethods) {
    const chip = METHOD_CHIPS.find((c) => c.id === methodId)
    if (chip) {
      parts.push(chip.queryTerm)
    }
  }

  // Simplify single-part wrapping when only preset is selected so students see the clean recipe
  let searchQuery = parts.join(' AND ')
  if (parts.length === 1 && params.presetId && !trimmedFreeText) {
    const preset = TOPIC_PRESETS.find((p) => p.id === params.presetId)
    if (preset) {
      searchQuery = preset.query
    }
  }

  const filters: string[] = []

  if (params.articleType === 'review') {
    filters.push('type:review')
  } else if (params.articleType === 'article') {
    filters.push('type:article')
  }

  const fromDate = getFromPublicationDate(params.yearRange, params.currentYear)
  if (fromDate) {
    filters.push(`from_publication_date:${fromDate}`)
  }

  if (
    params.journalScope === 'forensic-only' &&
    params.forensicIssns &&
    params.forensicIssns.length > 0
  ) {
    filters.push(`primary_location.source.issn:${params.forensicIssns.join('|')}`)
  }

  const sortParam = mapSortOption(params.sort, searchQuery.length > 0)

  const summarySegments: string[] = []
  if (searchQuery) {
    summarySegments.push(searchQuery)
  }
  if (filters.length > 0) {
    summarySegments.push(`Filters: ${filters.join(', ')}`)
  }

  return {
    searchQuery,
    filters,
    sortParam,
    displaySummary: summarySegments.join('\n'),
  }
}

export function buildThaiOpenAlexQuery(
  keyword: string,
  sort: SortOption = 'newest',
): {
  searchQuery: string
  filters: string[]
  sortParam: string
} {
  const cleaned = keyword.trim()
  const forensicBase = '("forensic" OR "DNA" OR "STR" OR "touch DNA" OR "trace DNA")'
  const searchQuery = cleaned ? `(${cleaned}) AND ${forensicBase}` : forensicBase

  return {
    searchQuery,
    filters: ['authorships.institutions.country_code:TH'],
    sortParam: mapSortOption(sort, true),
  }
}
