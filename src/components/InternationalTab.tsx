import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { METHOD_CHIPS, SUBSTRATE_CHIPS, TOPIC_PRESETS } from '../data/presets'
import { useDebounce } from '../hooks/useDebounce'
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
import { buildInternationalQuery } from '../utils/queryBuilder'
import { ErrorState } from './ErrorState'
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
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    TOPIC_PRESETS[0].id,
  )
  const [freeText, setFreeText] = useState('')
  const debouncedFreeText = useDebounce(freeText, 500)

  const [selectedQuartiles, setSelectedQuartiles] = useState<Set<Quartile>>(
    () => new Set<Quartile>(ALL_QUARTILES),
  )
  const [includeUnranked, setIncludeUnranked] = useState(true)
  const [journalScope, setJournalScope] = useState<JournalScope>('all')
  const [selectedSubstrates, setSelectedSubstrates] = useState<string[]>([])
  const [selectedMethods, setSelectedMethods] = useState<string[]>([])
  const [articleType, setArticleType] = useState<ArticleTypeFilter>('all')
  const [yearRange, setYearRange] = useState<YearRangeFilter>('all')
  // Default sort: Newest to Oldest (publication_date:desc)
  const [sort, setSort] = useState<SortOption>('newest')

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [queryPreviewOpen, setQueryPreviewOpen] = useState(false)
  const [queryCopied, setQueryCopied] = useState(false)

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
      buildInternationalQuery({
        presetId: selectedPresetId,
        freeText: debouncedFreeText,
        selectedSubstrates,
        selectedMethods,
        articleType,
        yearRange,
        sort,
        journalScope,
        forensicIssns,
      }),
    [
      selectedPresetId,
      debouncedFreeText,
      selectedSubstrates,
      selectedMethods,
      articleType,
      yearRange,
      sort,
      journalScope,
      forensicIssns,
    ],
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

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const isManualRetry = retryCounter !== lastRetryRef.current
    lastRetryRef.current = retryCounter

    const run = async () => {
      if (!builtQuery.searchQuery && builtQuery.filters.length === 0) {
        setPapers([])
        setTotalCount(0)
        setError(null)
        setLoading(false)
        return
      }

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
  }, [builtQuery, page, retryCounter, scimagoIndex, tciIndex])

  const effectiveIncludeUnranked =
    journalScope === 'forensic-only' ? false : includeUnranked

  const filteredPapers = useMemo(
    () =>
      filterPapersByQuartile(papers, selectedQuartiles, effectiveIncludeUnranked),
    [papers, selectedQuartiles, effectiveIncludeUnranked],
  )

  const activeFilterCount =
    selectedSubstrates.length +
    selectedMethods.length +
    (articleType !== 'all' ? 1 : 0) +
    (yearRange !== 'all' ? 1 : 0) +
    (journalScope !== 'all' ? 1 : 0) +
    (selectedQuartiles.size < 4 ? 1 : 0)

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

  const toggleSubstrate = (id: string) => {
    setSelectedSubstrates((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleMethod = (id: string) => {
    setSelectedMethods((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleResetFilters = () => {
    setSelectedQuartiles(new Set<Quartile>(ALL_QUARTILES))
    setIncludeUnranked(true)
    setJournalScope('all')
    setSelectedSubstrates([])
    setSelectedMethods([])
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

      {/* Substrate / Evidence Chips */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          พื้นผิว / วัตถุพยาน (Substrate — AND)
        </h3>
        <div className="flex flex-wrap gap-2">
          {SUBSTRATE_CHIPS.map((chip) => {
            const active = selectedSubstrates.includes(chip.id)
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleSubstrate(chip.id)}
                aria-pressed={active}
                className={`min-h-[42px] rounded-full border px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-100 text-zinc-900 font-semibold'
                    : 'border-zinc-200 bg-white text-zinc-800 hover:border-amber-300 hover:bg-amber-50/50'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Method / Technique Chips */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700">
          เทคนิค / วิธีการทดลอง (Method — AND)
        </h3>
        <div className="flex flex-wrap gap-2">
          {METHOD_CHIPS.map((chip) => {
            const active = selectedMethods.includes(chip.id)
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleMethod(chip.id)}
                aria-pressed={active}
                className={`min-h-[42px] rounded-full border px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-amber-300 font-semibold'
                    : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-stone-50'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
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
      {/* Search Bar + Privacy Banner */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="intl-search-input"
              type="search"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              placeholder="พิมพ์คำค้นเพิ่มเติม (เช่น Diamond Dye, cotton swab, hand washing)..."
              className="min-h-[46px] w-full rounded-xl border border-zinc-300 bg-[#FAFAF8] pl-11 pr-10 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 transition focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {freeText && (
              <button
                type="button"
                onClick={() => setFreeText('')}
                aria-label="ล้างคำค้น"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="intl-sort-select" className="sr-only">
              เรียงลำดับผลลัพธ์
            </label>
            <select
              id="intl-sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              className="min-h-[46px] w-full sm:w-auto rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm sm:text-[15px] font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="newest">ใหม่ล่าสุด → เก่าสุด</option>
              <option value="relevance">ความเกี่ยวข้อง (Relevance)</option>
              <option value="cited">อ้างอิงสูงสุด (Most Cited)</option>
            </select>
          </div>
        </div>

        <PrivacyBanner />

        {/* 6 Curated Topic Preset Buttons */}
        <div className="pt-1">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm sm:text-[15px] font-semibold text-zinc-900">
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              หัวข้อวิจัยสำเร็จรูป 6 ด้าน (คลิกเพื่อตั้งสูตรคำค้นทันที)
            </h2>
            {selectedPresetId && (
              <button
                type="button"
                onClick={() => setSelectedPresetId(null)}
                className="min-h-[36px] text-sm font-medium text-zinc-600 hover:text-zinc-950 underline cursor-pointer"
              >
                ไม่ใช้หัวข้อสำเร็จรูป
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {TOPIC_PRESETS.map((preset) => {
              const isSelected = selectedPresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`topic-preset-${preset.number}`}
                  onClick={() =>
                    setSelectedPresetId((prev) =>
                      prev === preset.id ? null : preset.id,
                    )
                  }
                  aria-pressed={isSelected}
                  className={`flex min-h-[64px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                      : 'border-zinc-200 bg-[#FAFAF8] text-zinc-900 hover:border-amber-400 hover:bg-amber-50/70'
                  }`}
                >
                  <span className="text-[15px] font-semibold leading-snug">
                    {preset.number}. {preset.title}
                  </span>
                  <span
                    className={`mt-0.5 text-sm leading-snug ${
                      isSelected ? 'text-amber-300' : 'text-zinc-600'
                    }`}
                  >
                    {preset.thaiSubtitle}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Educational "Show Search Query" Collapsible Panel */}
        <div className="border-t border-zinc-100 pt-3">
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

          {queryPreviewOpen && (
            <div
              data-testid="search-query-panel"
              className="mt-2 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100"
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
      </div>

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
            ตัวกรองวารสาร &amp; เทคนิคการทดลอง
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

      {/* Main Two-Column Layout (Responsive Filter Drawer / Desktop Sidebar + Results) */}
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

        {/* Results Column */}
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
              className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center"
            >
              <p className="text-base sm:text-lg font-semibold text-zinc-900">
                ไม่พบเปเปอร์ที่ตรงกับเงื่อนไขในหน้านี้
              </p>
              <p className="mt-2 text-sm sm:text-base text-zinc-600">
                ลองลดตัวกรองบางตัวออก หรือขยายช่วงปี หรือเปิดดูวารสารนอกชุดข้อมูล (Unranked / Other)
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm sm:text-[15px] font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                รีเซ็ตตัวกรอง
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPapers.map((paper) => (
                <PaperCard key={paper.id} paper={paper} />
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
    </section>
  )
}
