import { METHOD_CHIPS, SUBSTRATE_CHIPS, TOPIC_PRESETS } from '../data/presets'
import type {
  ArticleTypeFilter,
  JournalScope,
  SortOption,
  YearRangeFilter,
} from '../types/paper'
import {
  type KeywordTag,
  type SearchOperator,
  splitPositiveAndExclude,
} from './keywords'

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

export interface InternationalMultiQueryParams {
  tags: KeywordTag[]
  operator: SearchOperator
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
  isExcludeOnly?: boolean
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

/**
 * Formats a single keyword term for Boolean search:
 * quotes multi-word or hyphenated terms safely while keeping single words bare.
 */
export function formatBooleanTerm(raw: string): string {
  const cleaned = raw.replace(/"/g, '').trim()
  if (!cleaned) {
    return ''
  }
  if (/[\s-/]/.test(cleaned)) {
    return `"${cleaned}"`
  }
  return cleaned
}

/**
 * Converts multi-keyword tags + AND/OR operator + `-exclude` tags into an OpenAlex Boolean query.
 * Guards against exclude-only queries (`isExcludeOnly: true`).
 */
export function buildMultiKeywordBoolean(
  tags: KeywordTag[],
  operator: SearchOperator,
): {
  query: string
  positiveTerms: string[]
  excludeTerms: string[]
  isExcludeOnly: boolean
} {
  const { positive, exclude } = splitPositiveAndExclude(tags)

  if (positive.length === 0) {
    return {
      query: '',
      positiveTerms: [],
      excludeTerms: exclude,
      isExcludeOnly: exclude.length > 0,
    }
  }

  const formattedPos = positive.map(formatBooleanTerm).filter(Boolean)
  const formattedExc = exclude.map(formatBooleanTerm).filter(Boolean)

  let positiveClause = formattedPos.join(` ${operator} `)
  if (formattedPos.length > 1 && formattedExc.length > 0) {
    positiveClause = `(${positiveClause})`
  }

  const excludeClause = formattedExc.map((term) => `NOT ${term}`).join(' ')
  const query = excludeClause ? `${positiveClause} ${excludeClause}` : positiveClause

  return {
    query,
    positiveTerms: positive,
    excludeTerms: exclude,
    isExcludeOnly: false,
  }
}

/**
 * Formats multi-keyword tags cleanly for external search engines (Google / ThaiJO / ThaiLIS / Google Scholar).
 * Uses `OR` between terms in OR mode, spaces in AND mode, and `-"term"` / `-term` for exclude terms.
 */
export function buildExternalEngineQuery(
  tags: KeywordTag[],
  operator: SearchOperator,
): string {
  const { positive, exclude } = splitPositiveAndExclude(tags)
  if (positive.length === 0) {
    return ''
  }

  const formattedPos = positive.map(formatBooleanTerm).filter(Boolean)
  const formattedExc = exclude
    .map(formatBooleanTerm)
    .filter(Boolean)
    .map((term) => `-${term}`)

  const posPart =
    operator === 'OR' && formattedPos.length > 1
      ? formattedPos.join(' OR ')
      : formattedPos.join(' ')

  return [posPart, ...formattedExc].filter(Boolean).join(' ').trim()
}

export function buildInternationalMultiQuery(
  params: InternationalMultiQueryParams,
): BuiltOpenAlexQuery {
  const boolResult = buildMultiKeywordBoolean(params.tags, params.operator)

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

  const sortParam = mapSortOption(params.sort, boolResult.query.length > 0)

  const summarySegments: string[] = []
  if (boolResult.query) {
    summarySegments.push(boolResult.query)
  }
  if (filters.length > 0) {
    summarySegments.push(`Filters: ${filters.join(', ')}`)
  }

  return {
    searchQuery: boolResult.query,
    filters,
    sortParam,
    displaySummary: summarySegments.join('\n'),
    isExcludeOnly: boolResult.isExcludeOnly,
  }
}

export function buildThaiMultiOpenAlexQuery(
  tags: KeywordTag[],
  operator: SearchOperator,
  sort: SortOption = 'newest',
): {
  searchQuery: string
  filters: string[]
  sortParam: string
  isExcludeOnly: boolean
} {
  const boolResult = buildMultiKeywordBoolean(tags, operator)
  return {
    searchQuery: boolResult.query,
    filters: ['authorships.institutions.country_code:TH'],
    sortParam: mapSortOption(sort, boolResult.query.length > 0),
    isExcludeOnly: boolResult.isExcludeOnly,
  }
}

// Legacy compatibility helpers preserved for unit test coverage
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
