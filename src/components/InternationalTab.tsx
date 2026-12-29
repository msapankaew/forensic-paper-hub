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
  Q1: 'text-emerald-800 border-emerald-200 bg-emerald-50/80',
  Q2: 'text-blue-800 border-blue-200 bg-blue-50/80',
  Q3: 'text-amber-800 border-amber-200 bg-amber-50/80',
  Q4: 'text-slate-700 border-slate-300 bg-slate-100/90',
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
  const [sort, setSort] = useState<SortOption>('relevance')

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
      // Avoid firing a completely unbounded empty query when all terms are cleared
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
    setSort('relevance')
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
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          ขอบเขตวารสาร (Journal Scope)
        </h3>
        <div className="space-y-1.5">
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 hover:bg-slate-50">
            <input
              type="radio"
              name="journal-scope"
              checked={journalScope === 'all'}
              onChange={() => setJournalScope('all')}
              className="h-4 w-4 accent-[#0F2942]"
            />
            <span className="leading-snug">
              All Papers (with SCImago Q1–Q4 Badges)
            </span>
          </label>
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 hover:bg-slate-50">
            <input
              type="radio"
              name="journal-scope"
              checked={journalScope === 'forensic-only'}
              onChange={() => setJournalScope('forensic-only')}
              className="h-4 w-4 accent-[#0F2942]"
            />
            <span className="leading-snug">Forensic Journals Only (Q1–Q4)</span>
          </label>
        </div>
      </div>

      {/* SCImago Quartile Checkboxes */}
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          SCImago Quartile (Q1–Q4)
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {ALL_QUARTILES.map((q) => (
            <label
              key={q}
              className={`flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                selectedQuartiles.has(q)
                  ? QUARTILE_CHECK_COLORS[q]
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                id={`quartile-${q}`}
                checked={selectedQuartiles.has(q)}
                onChange={() => toggleQuartile(q)}
                className="h-4 w-4 accent-[#0F2942]"
              />
              <span>{q}</span>
            </label>
          ))}
        </div>

        <label
          className={`mt-2 flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:text-sm ${
            journalScope === 'forensic-only'
              ? 'cursor-not-allowed bg-slate-100 text-slate-400'
              : 'cursor-pointer bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <input
            type="checkbox"
            id="quartile-unranked"
            checked={effectiveIncludeUnranked}
            disabled={journalScope === 'forensic-only'}
            onChange={(e) => setIncludeUnranked(e.target.checked)}
            className="h-4 w-4 accent-[#0F2942]"
          />
          <span>รวมวารสารนอกชุดข้อมูล (Unranked / Other)</span>
        </label>
      </div>

      {/* Article Type */}
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          ประเภทบทความ (Article Type)
        </h3>
        <div className="flex flex-wrap gap-1.5">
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
              className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                articleType === opt.value
                  ? 'border-[#0F2942] bg-[#0F2942] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Year Range */}
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          ช่วงปีที่ตีพิมพ์ (Year Range)
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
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
              className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                yearRange === opt.value
                  ? 'border-[#0F2942] bg-[#0F2942] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Substrate / Evidence Chips */}
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          พื้นผิว / วัตถุพยาน (Substrate — AND)
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {SUBSTRATE_CHIPS.map((chip) => {
            const active = selectedSubstrates.includes(chip.id)
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleSubstrate(chip.id)}
                aria-pressed={active}
                className={`min-h-[38px] rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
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
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          เทคนิค / วิธีการทดลอง (Method — AND)
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {METHOD_CHIPS.map((chip) => {
            const active = selectedMethods.includes(chip.id)
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleMethod(chip.id)}
                aria-pressed={active}
                className={`min-h-[38px] rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-[#0F2942] bg-[#0F2942] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Reset Filters */}
      <div className="border-t border-slate-200 pt-3">
        <button
          type="button"
          onClick={handleResetFilters}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="intl-search-input"
              type="search"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              placeholder="พิมพ์คำค้นเพิ่มเติม (เช่น Diamond Dye, cotton swab, hand washing)..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {freeText && (
              <button
                type="button"
                onClick={() => setFreeText('')}
                aria-label="ล้างคำค้น"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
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
              className="min-h-[44px] w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="relevance">ความเกี่ยวข้อง (Relevance)</option>
              <option value="cited">อ้างอิงสูงสุด (Most Cited)</option>
              <option value="newest">ใหม่ล่าสุด (Newest)</option>
            </select>
          </div>
        </div>

        <PrivacyBanner />

        {/* 6 Curated Topic Preset Buttons */}
        <div className="pt-1">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700">
              <Sparkles className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              หัวข้อวิจัยสำเร็จรูป 6 ด้าน (คลิกเพื่อตั้งสูตรคำค้นทันที)
            </h2>
            {selectedPresetId && (
              <button
                type="button"
                onClick={() => setSelectedPresetId(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
              >
                ไม่ใช้หัวข้อสำเร็จรูป
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                  className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-[#0F2942] bg-[#0F2942] text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-teal-600/50 hover:bg-teal-50/40'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-semibold leading-snug">
                    {preset.number}. {preset.title}
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] sm:text-xs leading-snug ${
                      isSelected ? 'text-slate-200' : 'text-slate-500'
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
        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            data-testid="toggle-search-query"
            onClick={() => setQueryPreviewOpen((prev) => !prev)}
            aria-expanded={queryPreviewOpen}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium text-teal-800 transition hover:bg-teal-50 cursor-pointer"
          >
            <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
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
              className="mt-2 rounded-xl border border-slate-200 bg-slate-900 p-3.5 text-slate-100"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-teal-300">
                  Boolean Query &amp; OpenAlex Filters
                </span>
                <button
                  type="button"
                  onClick={handleCopyQuery}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-slate-700 cursor-pointer"
                >
                  {queryCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      คัดลอกแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      คัดลอกสูตร
                    </>
                  )}
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200 [overflow-wrap:anywhere]">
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
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Filter className="h-4 w-4 text-teal-700" aria-hidden="true" />
            ตัวกรองวารสาร &amp; เทคนิคการทดลอง
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-teal-700 px-2 py-0.5 text-xs font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </span>
          {mobileFilterOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Main Two-Column Layout (Responsive Filter Drawer / Desktop Sidebar + Results) */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside
          aria-label="ตัวกรองเปเปอร์ต่างประเทศ"
          className={mobileFilterOpen ? 'block' : 'hidden md:block'}
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:sticky md:top-4">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Filter className="h-4 w-4 text-teal-700" aria-hidden="true" />
                ตัวกรองการค้นหา
              </h2>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs sm:text-sm text-slate-600">
            <div>
              {loading ? (
                <span>กำลังค้นหาบทความจาก OpenAlex...</span>
              ) : (
                <span>
                  พบทั้งหมด{' '}
                  <strong className="font-semibold text-slate-900">
                    {totalCount.toLocaleString()}
                  </strong>{' '}
                  รายการ (แสดง{' '}
                  <strong className="font-semibold text-slate-900">
                    {filteredPapers.length}
                  </strong>{' '}
                  จาก {papers.length} รายการในหน้านี้)
                </span>
              )}
            </div>
            {fromCache && !loading && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                แคช 15 นาที
              </span>
            )}
          </div>

          {/* Client-side Quartile filter hidden-items notice */}
          {!loading && !error && papers.length > filteredPapers.length && (
            <div
              data-testid="quartile-hidden-notice"
              role="status"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sky-200/90 bg-sky-50/75 px-4 py-2.5 text-xs sm:text-sm text-sky-950"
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
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-sky-300 bg-white px-3 py-1 text-xs font-semibold text-sky-900 transition hover:bg-sky-100 cursor-pointer"
                    >
                      รวม Unranked / Other
                    </button>
                  )}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0F2942] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#173a5c] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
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
              className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"
            >
              <p className="text-base font-semibold text-slate-800">
                ไม่พบเปเปอร์ที่ตรงกับเงื่อนไขในหน้านี้
              </p>
              <p className="mt-1.5 text-sm text-slate-600">
                ลองลดตัวกรองบางตัวออก หรือขยายช่วงปี หรือเปิดดูวารสารนอกชุดข้อมูล (Unranked / Other)
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#173a5c] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                รีเซ็ตตัวกรอง
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPapers.map((paper) => (
                <PaperCard key={paper.id} paper={paper} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && !error && totalCount > DEFAULT_PER_PAGE && (
            <nav
              aria-label="แบ่งหน้าผลลัพธ์"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                ก่อนหน้า
              </button>

              <span className="text-xs sm:text-sm font-medium text-slate-600">
                หน้า {page} / {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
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
