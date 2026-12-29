import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Filter,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  EN_EXAMPLE_COMBOS,
  EN_KEYWORD_BANK_GROUPS,
  EN_STARTER_CHIPS,
} from '../data/forensicDictionary'
import {
  DEFAULT_PER_PAGE,
  OpenAlexError,
  searchOpenAlexWorks,
} from '../services/openalex'
import type {
  ArticleTypeFilter,
  JournalScope,
  PaperItem,
  Quartile,
  ScimagoDataset,
  ScimagoJournal,
  SortOption,
  TciJournal,
  YearRangeFilter,
} from '../types/paper'
import { copyToClipboard } from '../utils/clipboard'
import {
  collectForensicFilterIssns,
  filterPapersByQuartile,
} from '../utils/issn'
import {
  clearRecentSearches,
  type KeywordTag,
  loadRecentSearches,
  type RecentSearchEntry,
  removeRecentSearch,
  saveRecentSearch,
  type SearchOperator,
  splitPositiveAndExclude,
} from '../utils/keywords'
import { buildInternationalMultiQuery } from '../utils/queryBuilder'
import { ErrorState } from './ErrorState'
import { KeywordSearchBar } from './KeywordSearchBar'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'
import { PrivacyBanner } from './PrivacyBanner'

const ALL_QUARTILES: Quartile[] = ['Q1', 'Q2', 'Q3', 'Q4']

const QUARTILE_CHECK_COLORS: Record<Quartile, string> = {
  Q1: 'border-amber-500/40 bg-zinc-900 text-amber-300',
  Q2: 'border-amber-300 bg-amber-100 text-amber-950',
  Q3: 'border-stone-300 bg-stone-200 text-stone-900',
  Q4: 'border-slate-300 bg-slate-100 text-slate-800',
}

interface InternationalTabProps {
  scimagoDataset: ScimagoDataset | null
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
}

export function InternationalTab({
  scimagoDataset,
  scimagoIndex,
  tciIndex,
}: InternationalTabProps) {
  // Draft search bar state (starts EMPTY -> 0 auto-fetch on initial load)
  const [draftTags, setDraftTags] = useState<KeywordTag[]>([])
  const [inputValue, setInputValue] = useState('')
  const [operator, setOperator] = useState<SearchOperator>('AND')

  // Active committed search state (only set when user explicitly searches or clicks an example/recent)
  const [submittedTags, setSubmittedTags] = useState<KeywordTag[]>([])
  const [hasSearched, setHasSearched] = useState(false)

  // Filters & sort (default: Newest -> Oldest)
  const [selectedQuartiles, setSelectedQuartiles] = useState<Set<Quartile>>(
    () => new Set<Quartile>(ALL_QUARTILES),
  )
  const [includeUnranked, setIncludeUnranked] = useState(true)
  const [journalScope, setJournalScope] = useState<JournalScope>('all')
  const [articleType, setArticleType] = useState<ArticleTypeFilter>('all')
  const [yearRange, setYearRange] = useState<YearRangeFilter>('all')
  const [sort, setSort] = useState<SortOption>('newest')

  const [filtersOpen, setFiltersOpen] = useState(false)
  const [queryPreviewOpen, setQueryPreviewOpen] = useState(false)
  const [queryCopied, setQueryCopied] = useState(false)

  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(() =>
    loadRecentSearches('en'),
  )

  const [papers, setPapers] = useState<PaperItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [fromCache, setFromCache] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  const forensicIssns = useMemo(
    () => collectForensicFilterIssns(scimagoDataset, selectedQuartiles),
    [scimagoDataset, selectedQuartiles],
  )

  const builtQuery = useMemo(
    () =>
      buildInternationalMultiQuery({
        tags: submittedTags,
        operator,
        articleType,
        yearRange,
        sort,
        journalScope,
        forensicIssns,
      }),
    [
      submittedTags,
      operator,
      articleType,
      yearRange,
      sort,
      journalScope,
      forensicIssns,
    ],
  )

  const activePositiveTerms = useMemo(
    () => splitPositiveAndExclude(submittedTags).positive,
    [submittedTags],
  )

  const querySignature = `${builtQuery.searchQuery}|${builtQuery.filters.join(',')}|${builtQuery.sortParam}`
  const [pageState, setPageState] = useState<{ sig: string; page: number }>({
    sig: querySignature,
    page: 1,
  })
  const page = pageState.sig === querySignature ? pageState.page : 1
  const setPage = (updater: number | ((prev: number) => number)) => {
    setPageState((prev) => {
      const currentPage = prev.sig === querySignature ? prev.page : 1
      const nextPage =
        typeof updater === 'function' ? updater(currentPage) : updater
      return { sig: querySignature, page: nextPage }
    })
  }

  // Only fetch OpenAlex after the user initiates a search (0 calls on initial empty load)
  useEffect(() => {
    if (!hasSearched || !builtQuery.searchQuery || builtQuery.isExcludeOnly) {
      return
    }

    const controller = new AbortController()
    let active = true
    const isManualRetry = retryCounter !== lastRetryRef.current
    lastRetryRef.current = retryCounter

    const run = async () => {
      setLoading(true)
      setError(null)

      try {
        const result = await searchOpenAlexWorks({
          search: builtQuery.searchQuery,
          filters: builtQuery.filters,
          sort: builtQuery.sortParam,
          page,
          perPage: DEFAULT_PER_PAGE,
          signal: controller.signal,
          bypassCache: isManualRetry,
          scimagoIndex,
          tciIndex,
        })

        if (!active) {
          return
        }
        setPapers(result.papers)
        setTotalCount(result.totalCount)
        setFromCache(result.fromCache)
      } catch (err) {
        if (!active) {
          return
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return
        }
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        if (err instanceof OpenAlexError) {
          setError({ message: err.message, isRateLimit: err.isRateLimit })
        } else {
          setError({
            message: 'เกิดข้อผิดพลาดระหว่างการค้นหา กรุณาลองใหม่อีกครั้ง',
            isRateLimit: false,
          })
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    run()

    return () => {
      active = false
      controller.abort()
    }
  }, [hasSearched, builtQuery, page, retryCounter, scimagoIndex, tciIndex])

  const effectiveIncludeUnranked =
    journalScope === 'forensic-only' ? false : includeUnranked

  const filteredPapers = useMemo(
    () =>
      filterPapersByQuartile(papers, selectedQuartiles, effectiveIncludeUnranked),
    [papers, selectedQuartiles, effectiveIncludeUnranked],
  )

  const activeFilterCount =
    (articleType !== 'all' ? 1 : 0) +
    (yearRange !== 'all' ? 1 : 0) +
    (journalScope !== 'all' ? 1 : 0) +
    (selectedQuartiles.size < 4 ? 1 : 0)

  const executeSearch = (tagsToRun: KeywordTag[], opOverride?: SearchOperator) => {
    const nextOp = opOverride ?? operator
    const { positive } = splitPositiveAndExclude(tagsToRun)
    if (positive.length === 0) {
      return
    }
    setDraftTags(tagsToRun)
    setSubmittedTags(tagsToRun)
    if (opOverride) {
      setOperator(opOverride)
    }
    setHasSearched(true)
    setRecentSearches(saveRecentSearch('en', tagsToRun, nextOp))
  }

  const handleClearSearch = () => {
    setDraftTags([])
    setInputValue('')
    setSubmittedTags([])
    setHasSearched(false)
    setPapers([])
    setTotalCount(0)
    setError(null)
  }

  const handleRunExampleCombo = (terms: string[]) => {
    const comboTags: KeywordTag[] = terms.map((text) => ({ text, exclude: false }))
    setInputValue('')
    executeSearch(comboTags, 'AND')
  }

  const handleRunRecent = (entry: RecentSearchEntry) => {
    setInputValue('')
    executeSearch(entry.tags, entry.operator)
  }

  const toggleQuartile = (q: Quartile) => {
    setSelectedQuartiles((prev) => {
      const next = new Set(prev)
      if (next.has(q)) {
        next.delete(q)
      } else {
        next.add(q)
      }
      return next
    })
  }

  const handleResetFilters = () => {
    setSelectedQuartiles(new Set<Quartile>(ALL_QUARTILES))
    setIncludeUnranked(true)
    setJournalScope('all')
    setArticleType('all')
    setYearRange('all')
    setSort('newest')
    setPage(1)
  }

  const handleCopyQuery = async () => {
    if (!builtQuery.displaySummary) {
      return
    }
    await copyToClipboard(builtQuery.displaySummary)
    setQueryCopied(true)
    window.setTimeout(() => setQueryCopied(false), 2000)
  }

  const totalPages = Math.max(1, Math.min(100, Math.ceil(totalCount / DEFAULT_PER_PAGE)))

  return (
    <section aria-label="ค้นหาเปเปอร์ต่างประเทศ" className="space-y-4">
      {/* Calm Search-Engine Hero Box (idle) or Compact Top Search Bar (active) */}
      <div
        data-testid={hasSearched ? 'intl-active-search-bar' : 'intl-hero-search'}
        className={`rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4 ${
          !hasSearched ? 'mx-auto max-w-4xl my-2 sm:my-6' : ''
        }`}
      >
        <KeywordSearchBar
          tags={draftTags}
          onTagsChange={setDraftTags}
          inputValue={inputValue}
          onInputValueChange={setInputValue}
          operator={operator}
          onOperatorChange={setOperator}
          onSearch={(effectiveTags) => executeSearch(effectiveTags)}
          onClear={handleClearSearch}
          lang="en"
          starterChips={EN_STARTER_CHIPS}
          bankGroups={EN_KEYWORD_BANK_GROUPS}
          placeholder="ค้นหา เช่น shedder status, touch DNA, direct PCR"
          heroMode={!hasSearched}
          testIdPrefix="intl"
        />

        {/* Empty Home State: Brief Example Combos & Recent Searches */}
        {!hasSearched && (
          <div className="space-y-3 border-t border-zinc-100 pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-600">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                ตัวอย่าง:
              </span>
              {EN_EXAMPLE_COMBOS.map((combo, idx) => (
                <button
                  key={combo.label}
                  type="button"
                  data-testid={`intl-example-combo-${idx + 1}`}
                  onClick={() => handleRunExampleCombo(combo.tags)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                >
                  {combo.label}
                </button>
              ))}
            </div>

            {recentSearches.length > 0 && (
              <div data-testid="intl-recent-searches" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600">
                    <Clock className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                    ล่าสุด:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches('en')
                      setRecentSearches([])
                    }}
                    className="min-h-[44px] px-2 text-sm font-medium text-zinc-500 hover:text-zinc-900 underline cursor-pointer"
                  >
                    ล้างประวัติ
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((entry) => (
                    <div
                      key={entry.id}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-200 bg-[#FAFAF8] pl-3 pr-1.5 py-1 text-sm text-zinc-800"
                    >
                      <button
                        type="button"
                        onClick={() => handleRunRecent(entry)}
                        className="font-medium hover:text-amber-800 cursor-pointer"
                      >
                        {entry.tags
                          .map((t) => (t.exclude ? `-${t.text}` : t.text))
                          .join(` ${entry.operator} `)}
                      </button>
                      <button
                        type="button"
                        aria-label="ลบประวัติรายการนี้"
                        onClick={() =>
                          setRecentSearches(removeRecentSearch('en', entry.id))
                        }
                        className="ml-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Search Utility Row: Collapsed Filters + Collapsed Query Inspector + Sort */}
        {hasSearched && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="filter-toggle"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
              >
                <Filter className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                ตัวกรอง
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-xs font-semibold text-amber-300">
                    {activeFilterCount}
                  </span>
                )}
                {filtersOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                data-testid="toggle-search-query"
                onClick={() => setQueryPreviewOpen((prev) => !prev)}
                aria-expanded={queryPreviewOpen}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
              >
                <Code2 className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                สูตรคำค้น
                {queryPreviewOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="intl-sort-select" className="sr-only">
                เรียงลำดับ
              </label>
              <select
                id="intl-sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="newest">ใหม่ล่าสุด</option>
                <option value="relevance">ความเกี่ยวข้อง</option>
                <option value="cited">อ้างอิงสูงสุด</option>
              </select>
            </div>
          </div>
        )}

        {/* Collapsible Filter Drawer */}
        {hasSearched && filtersOpen && (
          <div
            data-testid="intl-filter-panel"
            className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Journal Scope */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-700">ขอบเขตวารสาร</h3>
                <div className="space-y-1.5">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 hover:bg-stone-50">
                    <input
                      type="radio"
                      name="journal-scope"
                      checked={journalScope === 'all'}
                      onChange={() => setJournalScope('all')}
                      className="h-4 w-4 accent-zinc-900"
                    />
                    <span>ทั้งหมด (พร้อมป้าย Q1–Q4)</span>
                  </label>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 hover:bg-stone-50">
                    <input
                      type="radio"
                      name="journal-scope"
                      checked={journalScope === 'forensic-only'}
                      onChange={() => setJournalScope('forensic-only')}
                      className="h-4 w-4 accent-zinc-900"
                    />
                    <span>เฉพาะวารสารนิติฯ (Q1–Q4)</span>
                  </label>
                </div>
              </div>

              {/* SCImago Quartile */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-700">SCImago Quartile</h3>
                <div className="grid grid-cols-4 gap-1.5">
                  {ALL_QUARTILES.map((q) => (
                    <label
                      key={q}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-sm font-semibold transition ${
                        selectedQuartiles.has(q)
                          ? QUARTILE_CHECK_COLORS[q]
                          : 'border-zinc-200 bg-white text-zinc-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        id={`quartile-${q}`}
                        checked={selectedQuartiles.has(q)}
                        onChange={() => toggleQuartile(q)}
                        className="h-4 w-4 accent-amber-500"
                      />
                      <span>{q}</span>
                    </label>
                  ))}
                </div>

                <label
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border border-zinc-200 px-3 py-2 text-sm ${
                    journalScope === 'forensic-only'
                      ? 'cursor-not-allowed bg-stone-100 text-zinc-400'
                      : 'cursor-pointer bg-white text-zinc-800 hover:bg-stone-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    id="quartile-unranked"
                    checked={effectiveIncludeUnranked}
                    disabled={journalScope === 'forensic-only'}
                    onChange={(e) => setIncludeUnranked(e.target.checked)}
                    className="h-4 w-4 accent-zinc-900"
                  />
                  <span>รวม Unranked</span>
                </label>
              </div>

              {/* Article Type */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-700">ประเภทบทความ</h3>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { value: 'all', label: 'ทั้งหมด' },
                      { value: 'review', label: 'Review' },
                      { value: 'article', label: 'Research' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setArticleType(opt.value)}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                        articleType === opt.value
                          ? 'border-zinc-900 bg-zinc-900 text-amber-300 font-semibold'
                          : 'border-zinc-200 bg-white text-zinc-800 hover:bg-stone-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Year Range */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-700">ช่วงปี</h3>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { value: '3y', label: '3 ปี' },
                      { value: '5y', label: '5 ปี' },
                      { value: '10y', label: '10 ปี' },
                      { value: 'all', label: 'ทั้งหมด' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setYearRange(opt.value)}
                      className={`min-h-[44px] rounded-xl border px-2 py-2 text-sm font-medium transition cursor-pointer ${
                        yearRange === opt.value
                          ? 'border-zinc-900 bg-zinc-900 text-amber-300 font-semibold'
                          : 'border-zinc-200 bg-white text-zinc-800 hover:bg-stone-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-zinc-200 pt-3">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 transition hover:bg-stone-100 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                ล้างตัวกรอง
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Search Query Inspector */}
        {hasSearched && queryPreviewOpen && (
          <div
            data-testid="search-query-panel"
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-amber-300">
                OpenAlex Query
              </span>
              <button
                type="button"
                onClick={handleCopyQuery}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 cursor-pointer"
              >
                {queryCopied ? (
                  <>
                    <Check className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    คัดลอกแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    คัดลอก
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-zinc-200 [overflow-wrap:anywhere]">
              {builtQuery.displaySummary || '(ยังไม่ได้ระบุคำค้น)'}
            </pre>
          </div>
        )}

        <PrivacyBanner />
      </div>

      {/* Results Area (Rendered ONLY after user searches) */}
      {hasSearched && (
        <div className="space-y-4">
          {/* Concise Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm sm:text-[15px] text-zinc-700">
            <div>
              {loading ? (
                <span>กำลังค้นหา...</span>
              ) : (
                <span>
                  พบ{' '}
                  <strong className="font-semibold text-zinc-900">
                    {totalCount.toLocaleString()}
                  </strong>{' '}
                  รายการ
                  {papers.length !== filteredPapers.length && (
                    <span>
                      {' '}
                      (แสดง {filteredPapers.length}/{papers.length})
                    </span>
                  )}
                </span>
              )}
            </div>
            {fromCache && !loading && (
              <span className="rounded-md bg-stone-200/70 px-2 py-0.5 text-xs font-medium text-zinc-600">
                แคช
              </span>
            )}
          </div>

          {/* Client-side Quartile filter hidden-items notice */}
          {!loading && !error && papers.length > filteredPapers.length && (
            <div
              data-testid="quartile-hidden-notice"
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-zinc-900"
            >
              <p className="min-w-0 break-words">
                ซ่อน{' '}
                <strong className="font-semibold">
                  {papers.length - filteredPapers.length}
                </strong>{' '}
                รายการตามตัวกรอง
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {!effectiveIncludeUnranked &&
                  journalScope !== 'forensic-only' &&
                  papers.some((p) => !p.scimagoMatch) && (
                    <button
                      type="button"
                      onClick={() => setIncludeUnranked(true)}
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                    >
                      รวม Unranked
                    </button>
                  )}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  แสดงทั้งหมด
                </button>
              </div>
            </div>
          )}

          {/* Loading / Error / Empty / Cards */}
          {loading ? (
            <LoadingSkeleton count={4} />
          ) : error ? (
            <ErrorState
              message={error.message}
              isRateLimit={error.isRateLimit}
              onRetry={() => setRetryCounter((prev) => prev + 1)}
            />
          ) : filteredPapers.length === 0 ? (
            <div
              data-testid="empty-state"
              className="rounded-2xl border border-dashed border-zinc-300 bg-white p-7 text-center space-y-3"
            >
              <p className="text-base font-semibold text-zinc-900">
                ไม่พบเปเปอร์ที่ตรงเงื่อนไข
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {operator === 'AND' && activePositiveTerms.length >= 2 && (
                  <button
                    type="button"
                    data-testid="recovery-switch-or"
                    onClick={() => setOperator('OR')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400 bg-amber-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-200 cursor-pointer"
                  >
                    เปลี่ยนเป็น OR
                  </button>
                )}
                {journalScope === 'forensic-only' && (
                  <button
                    type="button"
                    data-testid="recovery-all-papers"
                    onClick={() => setJournalScope('all')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-stone-100 cursor-pointer"
                  >
                    ค้นทุกวารสาร
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  ล้างตัวกรอง
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPapers.map((paper) => (
                <PaperCard
                  key={paper.id}
                  paper={paper}
                  highlightTerms={activePositiveTerms}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && !error && totalCount > DEFAULT_PER_PAGE && (
            <nav
              aria-label="แบ่งหน้าผลลัพธ์"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                ก่อนหน้า
              </button>

              <span className="text-sm font-medium text-zinc-700">
                หน้า {page} / {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                ถัดไป
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  )
}
