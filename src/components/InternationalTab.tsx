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

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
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

  // Only fetch OpenAlex after the user initiates a search (0 calls on initial empty load!)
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
            message: 'เกิดข้อผิดพลาดที่ไม่คาดคิดระหว่างการค้นหา กรุณาลองใหม่อีกครั้ง',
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

  const filterPanelContent = (
    <div className="space-y-5">
      {/* Journal Scope Toggle */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          ขอบเขตวารสาร (Journal Scope)
        </h3>
        <div className="space-y-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 hover:bg-stone-50">
            <input
              type="radio"
              name="journal-scope"
              checked={journalScope === 'all'}
              onChange={() => setJournalScope('all')}
              className="h-4 w-4 accent-zinc-900"
            />
            <span className="leading-snug">
              All Papers (with SCImago Q1–Q4 Badges)
            </span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 hover:bg-stone-50">
            <input
              type="radio"
              name="journal-scope"
              checked={journalScope === 'forensic-only'}
              onChange={() => setJournalScope('forensic-only')}
              className="h-4 w-4 accent-zinc-900"
            />
            <span className="leading-snug">Forensic Journals Only (Q1–Q4)</span>
          </label>
        </div>
      </div>

      {/* SCImago Quartile Checkboxes */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          SCImago Quartile (Q1–Q4)
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {ALL_QUARTILES.map((q) => (
            <label
              key={q}
              className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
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
          className={`mt-2 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-zinc-200 px-3.5 py-2 text-sm ${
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
          <span>รวมวารสารนอกชุดข้อมูล (Unranked / Other)</span>
        </label>
      </div>

      {/* Article Type */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          ประเภทบทความ (Article Type)
        </h3>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { value: 'all', label: 'ทั้งหมด' },
              { value: 'review', label: 'Review Paper (ปูพื้นฐาน)' },
              { value: 'article', label: 'Original Research' },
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
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          ช่วงปีที่ตีพิมพ์ (Year Range)
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: '3y', label: '3 ปีล่าสุด' },
              { value: '5y', label: '5 ปีล่าสุด' },
              { value: '10y', label: '10 ปีล่าสุด' },
              { value: 'all', label: 'ทั้งหมด' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setYearRange(opt.value)}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-medium transition cursor-pointer ${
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

      {/* Reset Filters */}
      <div className="border-t border-zinc-200 pt-3">
        <button
          type="button"
          onClick={handleResetFilters}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-stone-100 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          ล้างตัวกรองทั้งหมด
        </button>
      </div>
    </div>
  )

  return (
    <section aria-label="ค้นหาเปเปอร์ต่างประเทศ" className="space-y-5">
      {/* Search-Engine-First Hero Box (centered when idle) or Pinned Top Search Bar (when active) */}
      <div
        data-testid={hasSearched ? 'intl-active-search-bar' : 'intl-hero-search'}
        className={`rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4 ${
          !hasSearched ? 'mx-auto max-w-4xl my-2 sm:my-6' : ''
        }`}
      >
        {!hasSearched && (
          <div className="text-center space-y-1.5 pb-1">
            <h2 className="text-xl sm:text-2xl font-bold text-zinc-900">
              ค้นหาเปเปอร์ต่างประเทศ (OpenAlex + SCImago Q1–Q4)
            </h2>
            <p className="text-sm sm:text-base text-zinc-600">
              พิมพ์หลายคำค้นพร้อมกันได้อย่างอิสระ หรือคลิกคำค้นด้านล่างเพื่อผสมคำค้นหาแบบ Google Scholar
            </p>
          </div>
        )}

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
          placeholder="พิมพ์คำค้น เช่น shedder status, glass, direct PCR (กด Enter หรือ , เพื่อเพิ่มคำ)..."
          heroMode={!hasSearched}
          testIdPrefix="intl"
        />

        <PrivacyBanner />

        {/* Empty Home State: Example Combos & Recent Searches */}
        {!hasSearched && (
          <div className="space-y-4 border-t border-zinc-100 pt-4">
            {/* One-Click Example Combos */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                ตัวอย่างการค้นหาหลายคำ (คลิกเพื่อค้นหาทันที):
              </p>
              <div className="flex flex-wrap gap-2">
                {EN_EXAMPLE_COMBOS.map((combo, idx) => (
                  <button
                    key={combo.label}
                    type="button"
                    data-testid={`intl-example-combo-${idx + 1}`}
                    onClick={() => handleRunExampleCombo(combo.tags)}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                  >
                    {combo.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Searches (localStorage) */}
            {recentSearches.length > 0 && (
              <div data-testid="intl-recent-searches" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
                    <Clock className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                    การค้นหาล่าสุดของคุณ:
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches('en')
                      setRecentSearches([])
                    }}
                    className="text-sm font-medium text-zinc-500 hover:text-zinc-900 underline cursor-pointer"
                  >
                    ล้างประวัติ
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((entry) => (
                    <div
                      key={entry.id}
                      className="inline-flex min-h-[40px] items-center rounded-xl border border-zinc-200 bg-[#FAFAF8] pl-3 pr-1.5 py-1 text-sm text-zinc-800"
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
                        className="ml-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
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

        {/* Active Search Utility Row: Sort + Educational Boolean Query Inspector */}
        {hasSearched && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
            <button
              type="button"
              data-testid="toggle-search-query"
              onClick={() => setQueryPreviewOpen((prev) => !prev)}
              aria-expanded={queryPreviewOpen}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-sm sm:text-[15px] font-semibold text-zinc-900 transition hover:bg-amber-50 cursor-pointer"
            >
              <Code2 className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              ดูสูตรคำค้น (Show Search Query)
              {queryPreviewOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="intl-sort-select" className="text-sm font-medium text-zinc-600">
                เรียงตาม:
              </label>
              <select
                id="intl-sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm sm:text-[15px] font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="newest">ใหม่ล่าสุด → เก่าสุด</option>
                <option value="relevance">ความเกี่ยวข้อง (Relevance)</option>
                <option value="cited">อ้างอิงสูงสุด (Most Cited)</option>
              </select>
            </div>
          </div>
        )}

        {hasSearched && queryPreviewOpen && (
          <div
            data-testid="search-query-panel"
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-amber-300">
                Boolean Query &amp; OpenAlex Filters
              </span>
              <button
                type="button"
                onClick={handleCopyQuery}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 cursor-pointer"
              >
                {queryCopied ? (
                  <>
                    <Check className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    คัดลอกแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    คัดลอกสูตร
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-zinc-200 [overflow-wrap:anywhere]">
              {builtQuery.displaySummary || '(ยังไม่ได้ระบุคำค้น)'}
            </pre>
          </div>
        )}
      </div>

      {/* Results & Filters Area (Rendered ONLY after user searches) */}
      {hasSearched && (
        <>
          {/* Mobile Collapsible Filter Toggle (<768px) */}
          <div className="md:hidden">
            <button
              type="button"
              data-testid="mobile-filter-toggle"
              onClick={() => setMobileFilterOpen((prev) => !prev)}
              aria-expanded={mobileFilterOpen}
              className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-zinc-300 bg-white px-4 py-3 text-[15px] font-semibold text-zinc-900 shadow-xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Filter className="h-4 w-4 text-amber-700" aria-hidden="true" />
                ตัวกรองวารสาร (Q1–Q4 / ปี / ประเภท)
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-sm font-semibold text-amber-300">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              {mobileFilterOpen ? (
                <ChevronUp className="h-5 w-5 text-zinc-600" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-5 w-5 text-zinc-600" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-[296px_minmax(0,1fr)] lg:grid-cols-[312px_minmax(0,1fr)]">
            <aside
              aria-label="ตัวกรองเปเปอร์ต่างประเทศ"
              className={mobileFilterOpen ? 'block' : 'hidden md:block'}
            >
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs md:sticky md:top-4">
                <div className="mb-3 flex items-center justify-between border-b border-zinc-100 pb-2.5">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                    <Filter className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    ตัวกรองการค้นหา
                  </h2>
                  {activeFilterCount > 0 && (
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-zinc-900">
                      {activeFilterCount} ตัวกรอง
                    </span>
                  )}
                </div>
                {filterPanelContent}
              </div>
            </aside>

            <div className="min-w-0 space-y-4">
              {/* Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm sm:text-[15px] text-zinc-700">
                <div>
                  {loading ? (
                    <span>กำลังค้นหาบทความจาก OpenAlex...</span>
                  ) : (
                    <span>
                      พบทั้งหมด{' '}
                      <strong className="font-semibold text-zinc-900">
                        {totalCount.toLocaleString()}
                      </strong>{' '}
                      รายการ (แสดง{' '}
                      <strong className="font-semibold text-zinc-900">
                        {filteredPapers.length}
                      </strong>{' '}
                      จาก {papers.length} รายการในหน้านี้)
                    </span>
                  )}
                </div>
                {fromCache && !loading && (
                  <span className="rounded-md bg-stone-100 px-2.5 py-0.5 text-sm text-zinc-600">
                    แคช 15 นาที
                  </span>
                )}
              </div>

              {/* Client-side Quartile filter hidden-items notice */}
              {!loading && !error && papers.length > filteredPapers.length && (
                <div
                  data-testid="quartile-hidden-notice"
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm sm:text-[15px] text-zinc-900"
                >
                  <p className="min-w-0 break-words">
                    ซ่อน{' '}
                    <strong className="font-semibold">
                      {papers.length - filteredPapers.length}
                    </strong>{' '}
                    จาก {papers.length} รายการในหน้านี้ตามตัวกรอง Quartile / วารสาร
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {!effectiveIncludeUnranked &&
                      journalScope !== 'forensic-only' &&
                      papers.some((p) => !p.scimagoMatch) && (
                        <button
                          type="button"
                          onClick={() => setIncludeUnranked(true)}
                          className="inline-flex min-h-[40px] items-center rounded-lg border border-amber-400 bg-white px-3.5 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                        >
                          รวม Unranked / Other
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-sm font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      แสดงทุก Quartile
                    </button>
                  </div>
                </div>
              )}

              {/* Loading / Error / Empty (with Zero-Results Smart Recovery) / Cards */}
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
                  className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center space-y-3"
                >
                  <p className="text-base sm:text-lg font-semibold text-zinc-900">
                    ไม่พบเปเปอร์ที่ตรงกับเงื่อนไขในหน้านี้
                  </p>
                  <p className="text-sm sm:text-base text-zinc-600">
                    ลองลดตัวกรองบางตัวออก ขยายช่วงปี หรือเปลี่ยนโหมดรวมคำค้นเป็น OR
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    {operator === 'AND' && activePositiveTerms.length >= 2 && (
                      <button
                        type="button"
                        data-testid="recovery-switch-or"
                        onClick={() => setOperator('OR')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400 bg-amber-100 px-4 py-2.5 text-sm sm:text-[15px] font-semibold text-zinc-950 transition hover:bg-amber-200 cursor-pointer"
                      >
                        ลองเปลี่ยนเป็นโหมด OR (มีคำใดคำหนึ่ง)
                      </button>
                    )}
                    {journalScope === 'forensic-only' && (
                      <button
                        type="button"
                        data-testid="recovery-all-papers"
                        onClick={() => setJournalScope('all')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm sm:text-[15px] font-semibold text-zinc-900 transition hover:bg-stone-100 cursor-pointer"
                      >
                        ขยายค้นเป็น All Papers
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm sm:text-[15px] font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      รีเซ็ตตัวกรอง
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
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
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm sm:text-[15px] font-medium text-zinc-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    ก่อนหน้า
                  </button>

                  <span className="text-sm sm:text-[15px] font-medium text-zinc-700">
                    หน้า {page} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm sm:text-[15px] font-medium text-zinc-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                  >
                    ถัดไป
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </nav>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
