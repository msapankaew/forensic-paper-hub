import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  GraduationCap,
  Info,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TH_EXAMPLE_COMBOS,
  TH_KEYWORD_BANK_GROUPS,
  TH_STARTER_CHIPS,
} from '../data/forensicDictionary'
import { THAI_LIBRARY_NOTE } from '../data/presets'
import {
  buildThaiJournalSearchUrl,
  THAI_FORENSIC_JOURNALS,
} from '../data/thaiForensicJournals'
import {
  DEFAULT_PER_PAGE,
  OpenAlexError,
  searchOpenAlexWorks,
} from '../services/openalex'
import type {
  PaperItem,
  ScimagoJournal,
  SortOption,
  TciFilterOption,
  TciJournal,
  ThaiOpenAlexScope,
} from '../types/paper'
import { copyToClipboard } from '../utils/clipboard'
import { extractHighlightTerms } from '../utils/highlight'
import { filterPapersByTciTier } from '../utils/issn'
import {
  clearRecentSearches,
  loadRecentSearches,
  type RecentSearchEntry,
  removeRecentSearch,
  saveRecentSearch,
} from '../utils/keywords'
import {
  buildThaiFreeTextOpenAlexQuery,
  normalizeFreeTextQuery,
} from '../utils/queryBuilder'
import { buildThaiQuickLaunchUrls } from '../utils/url'
import { ErrorState } from './ErrorState'
import { KeywordSearchBar } from './KeywordSearchBar'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'
import { PrivacyBanner } from './PrivacyBanner'

interface ThaiTabProps {
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  initialSearchQuery?: string
}

export function ThaiTab({
  scimagoIndex,
  tciIndex,
  initialSearchQuery,
}: ThaiTabProps) {
  const initialNormalized = initialSearchQuery
    ? normalizeFreeTextQuery(initialSearchQuery)
    : ''

  // Draft free-text search state (EMPTY by default when visiting tab directly -> 0 auto-fetch)
  const [inputValue, setInputValue] = useState(initialNormalized)

  // Active committed search state
  const [submittedQuery, setSubmittedQuery] = useState(initialNormalized)
  const [hasSearched, setHasSearched] = useState(Boolean(initialNormalized))

  const [copiedQuery, setCopiedQuery] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)

  // Live OpenAlex TH scope, TCI filter & sort (default: Thai journals / ThaiJO + Newest -> Oldest)
  const [thaiScope, setThaiScope] = useState<ThaiOpenAlexScope>('thai-journals')
  const [tciFilter, setTciFilter] = useState<TciFilterOption>('all')
  const [sort, setSort] = useState<SortOption>('newest')

  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(() => {
    if (initialNormalized) {
      try {
        return saveRecentSearch('th', initialNormalized)
      } catch {
        // Never allow storage errors to abort initial search handoff
      }
    }
    return loadRecentSearches('th')
  })

  const [papers, setPapers] = useState<PaperItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  // Normalized live query for external helpers & direct OJS journal search links
  const liveQuery = useMemo(
    () => normalizeFreeTextQuery(inputValue) || submittedQuery,
    [inputValue, submittedQuery],
  )
  const quickLinks = useMemo(
    () => buildThaiQuickLaunchUrls(liveQuery),
    [liveQuery],
  )

  const builtThaiQuery = useMemo(
    () => buildThaiFreeTextOpenAlexQuery(submittedQuery, thaiScope, sort),
    [submittedQuery, thaiScope, sort],
  )

  const highlightTerms = useMemo(
    () => extractHighlightTerms(builtThaiQuery.searchQuery),
    [builtThaiQuery.searchQuery],
  )

  const querySignature = `${builtThaiQuery.searchQuery}|${builtThaiQuery.filters.join(',')}|${builtThaiQuery.sortParam}`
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

  // Zero auto-fetch on initial load — only runs when user initiates a search!
  useEffect(() => {
    if (!hasSearched || !builtThaiQuery.searchQuery) {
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
        const res = await searchOpenAlexWorks({
          search: builtThaiQuery.searchQuery,
          filters: builtThaiQuery.filters,
          sort: builtThaiQuery.sortParam,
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
        setPapers(res.papers)
        setTotalCount(res.totalCount)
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
            message: 'ไม่สามารถโหลดงานวิจัยไทยจาก OpenAlex ได้ กรุณาลองใหม่อีกครั้ง',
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
  }, [hasSearched, builtThaiQuery, page, retryCounter, scimagoIndex, tciIndex])

  const filteredPapers = useMemo(
    () => filterPapersByTciTier(papers, tciFilter),
    [papers, tciFilter],
  )

  const executeSearch = (rawQuery: string) => {
    const normalized = normalizeFreeTextQuery(rawQuery)
    if (!normalized) {
      return
    }
    const isRepeatSubmit = hasSearched && submittedQuery === normalized
    setInputValue(normalized)
    setSubmittedQuery(normalized)
    setHasSearched(true)
    setPage(1)
    if (isRepeatSubmit) {
      setRetryCounter((prev) => prev + 1)
    }
    try {
      setRecentSearches(saveRecentSearch('th', normalized))
    } catch {
      // Never allow storage errors to abort search submission
    }
  }

  const handleClearSearch = () => {
    setInputValue('')
    setSubmittedQuery('')
    setHasSearched(false)
    setPapers([])
    setTotalCount(0)
    setError(null)
  }

  const handleCopyQuery = async () => {
    if (!liveQuery) {
      return
    }
    await copyToClipboard(liveQuery)
    setCopiedQuery(true)
    window.setTimeout(() => setCopiedQuery(false), 2000)
  }

  const totalPages = Math.max(1, Math.min(100, Math.ceil(totalCount / DEFAULT_PER_PAGE)))

  return (
    <section aria-label="ค้นหาเปเปอร์ไทยและวิทยานิพนธ์" className="space-y-4">
      {/* Calm Search-Engine Hero Box or Compact Top Search Box */}
      <div
        data-testid={hasSearched ? 'thai-active-search-bar' : 'thai-hero-search'}
        className={`rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4 ${
          !hasSearched ? 'mx-auto max-w-4xl my-2 sm:my-6' : ''
        }`}
      >
        <KeywordSearchBar
          value={inputValue}
          onChange={setInputValue}
          onSearch={executeSearch}
          onClear={handleClearSearch}
          lang="th"
          starterChips={TH_STARTER_CHIPS}
          bankGroups={TH_KEYWORD_BANK_GROUPS}
          placeholder="พิมพ์คำค้นไทย/อังกฤษ เว้นวรรค หรือประโยค..."
          heroMode={!hasSearched}
          testIdPrefix="thai"
        />

        {/* Compact External Backup Search Helpers (shown whenever a query exists) */}
        {liveQuery && (
          <div
            data-testid="thai-quick-actions"
            className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <a
                href={quickLinks.thaijoSearch}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="thai-backup-thaijo-all"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-3.5 py-2 text-sm sm:text-[15px] font-semibold text-white shadow-xs transition hover:bg-zinc-800"
              >
                <ExternalLink className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                ค้นรวมทุกวารสาร ThaiJO
              </a>

              <a
                href={quickLinks.thailisSearch}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="thai-backup-thailis"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-200 px-3.5 py-2 text-sm sm:text-[15px] font-semibold text-zinc-950 shadow-xs transition hover:bg-amber-300"
              >
                <GraduationCap className="h-4 w-4 shrink-0 text-zinc-900" aria-hidden="true" />
                ThaiLIS (วิทยานิพนธ์)
              </a>

              <a
                href={quickLinks.googleScholarTh}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="thai-backup-scholar"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm sm:text-[15px] font-semibold text-zinc-900 shadow-xs transition hover:bg-stone-100"
              >
                <ExternalLink className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden="true" />
                Google Scholar (ไทย)
              </a>

              <button
                type="button"
                data-testid="thai-backup-copy"
                onClick={handleCopyQuery}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-stone-100 px-3.5 py-2 text-sm sm:text-[15px] font-semibold text-zinc-900 transition hover:bg-stone-200 cursor-pointer"
              >
                {copiedQuery ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    คัดลอกแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    คัดลอกคำค้น
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-sm text-zinc-600">
              <Info className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="min-w-0 break-words">
                {THAI_LIBRARY_NOTE}{' '}
                <a
                  href={quickLinks.thailisPortal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-zinc-900 underline decoration-amber-500 hover:text-amber-800"
                >
                  เปิด ThaiLIS TDC
                </a>
              </p>
            </div>
          </div>
        )}

        {/* Empty Home State: Brief Example Combos & Recent Searches */}
        {!hasSearched && (
          <div className="space-y-3 border-t border-zinc-100 pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-600">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                ตัวอย่าง:
              </span>
              {TH_EXAMPLE_COMBOS.map((combo, idx) => (
                <button
                  key={combo.label}
                  type="button"
                  data-testid={`thai-example-combo-${idx + 1}`}
                  onClick={() => executeSearch(combo.query)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                >
                  {combo.label}
                </button>
              ))}
            </div>

            {recentSearches.length > 0 && (
              <div data-testid="thai-recent-searches" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600">
                    <Clock className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                    ล่าสุด:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches('th')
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
                        onClick={() => executeSearch(entry.query)}
                        className="font-medium hover:text-amber-800 cursor-pointer break-words text-left"
                      >
                        {entry.query}
                      </button>
                      <button
                        type="button"
                        aria-label="ลบประวัติรายการนี้"
                        onClick={() =>
                          setRecentSearches(removeRecentSearch('th', entry.id))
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

        <PrivacyBanner />
      </div>

      {/* Collapsible Direct OJS ThaiJO Forensic Journal Directory */}
      <div
        className={`rounded-2xl border border-zinc-200 bg-white shadow-xs overflow-x-clip ${
          !hasSearched ? 'mx-auto max-w-4xl' : ''
        }`}
      >
        <button
          type="button"
          data-testid="thaijo-directory-toggle"
          onClick={() => setDirectoryOpen((prev) => !prev)}
          aria-expanded={directoryOpen}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 sm:px-5 text-left transition hover:bg-amber-50/50 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-sm sm:text-[15px] font-semibold text-zinc-900">
            <BookOpen className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
            ค้นตรงในวารสารนิติวิทยาศาสตร์ไทย (ThaiJO) ({THAI_FORENSIC_JOURNALS.length})
          </span>
          {directoryOpen ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-zinc-600" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-zinc-600" aria-hidden="true" />
          )}
        </button>

        {directoryOpen && (
          <div
            data-testid="thaijo-directory-panel"
            className="border-t border-zinc-200 bg-[#FAFAF8] p-4"
          >
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {THAI_FORENSIC_JOURNALS.map((journal) => {
                const safeHref = buildThaiJournalSearchUrl(journal, liveQuery)
                if (!safeHref) {
                  return null
                }
                const isDirectOjsSearch = journal.linkType === 'portal' && Boolean(liveQuery)
                return (
                  <a
                    key={journal.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`thaijo-journal-${journal.id}`}
                    data-link-type={journal.linkType}
                    className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-3.5 transition hover:border-amber-400 hover:shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] sm:text-base font-semibold text-zinc-900 group-hover:text-amber-900 break-words">
                          {journal.thaiTitle}
                        </h3>
                        <ExternalLink
                          className="mt-1 h-4 w-4 shrink-0 text-zinc-400 group-hover:text-amber-700"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-0.5 text-sm text-zinc-600 break-words">
                        {journal.englishTitle}
                      </p>
                    </div>
                    {isDirectOjsSearch && (
                      <span className="mt-2 inline-flex w-fit items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-950">
                        ค้นตรงบน ThaiJO OJS
                      </span>
                    )}
                  </a>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Live Thai Research Feed (OpenAlex TH + TCI Badges) — Rendered ONLY after user searches */}
      {hasSearched && (
        <div className="space-y-4">
          {/* 2-Option Thai Scope Toggle above OpenAlex Results */}
          <div
            role="group"
            aria-label="ขอบเขตแหล่งงานวิจัยไทย"
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-2.5 shadow-xs"
          >
            <button
              type="button"
              data-testid="thai-scope-journals"
              aria-pressed={thaiScope === 'thai-journals'}
              onClick={() => setThaiScope('thai-journals')}
              className={`min-h-[44px] flex-1 sm:flex-none rounded-xl px-4 py-2 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                thaiScope === 'thai-journals'
                  ? 'bg-zinc-900 text-amber-300 shadow-xs'
                  : 'bg-[#FAFAF8] text-zinc-800 hover:bg-amber-50'
              }`}
            >
              วารสารไทย (ThaiJO / TH)
            </button>
            <button
              type="button"
              data-testid="thai-scope-researchers"
              aria-pressed={thaiScope === 'thai-researchers'}
              onClick={() => setThaiScope('thai-researchers')}
              className={`min-h-[44px] flex-1 sm:flex-none rounded-xl px-4 py-2 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                thaiScope === 'thai-researchers'
                  ? 'bg-zinc-900 text-amber-300 shadow-xs'
                  : 'bg-[#FAFAF8] text-zinc-800 hover:bg-amber-50'
              }`}
            >
              นักวิจัยไทย (รวมวารสารนอก)
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="กรองระดับวารสาร TCI">
              {(['all', 'TCI กลุ่ม 1', 'TCI กลุ่ม 2'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTciFilter(tier)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                    tciFilter === tier
                      ? 'border-zinc-900 bg-zinc-900 text-amber-300'
                      : 'border-zinc-200 bg-white text-zinc-800 hover:bg-amber-50'
                  }`}
                >
                  {tier === 'all' ? 'ทั้งหมด' : tier}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="thai-sort-select" className="sr-only">
                เรียงลำดับงานวิจัยไทย
              </label>
              <select
                id="thai-sort-select"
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

          <div className="px-1 text-sm sm:text-[15px] text-zinc-700">
            {loading ? (
              <span>กำลังค้นหางานวิจัยไทย...</span>
            ) : (
              <span>
                {thaiScope === 'thai-journals'
                  ? 'พบในวารสารไทย (ThaiJO / TH)'
                  : 'พบงานวิจัยนักวิจัยไทย (รวมวารสารนอก)'}{' '}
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

          {loading ? (
            <LoadingSkeleton count={3} />
          ) : error ? (
            <ErrorState
              message={error.message}
              isRateLimit={error.isRateLimit}
              onRetry={() => setRetryCounter((prev) => prev + 1)}
            />
          ) : filteredPapers.length === 0 ? (
            <div
              data-testid="thai-empty-state"
              className="rounded-2xl border border-dashed border-zinc-300 bg-white p-7 text-center space-y-3"
            >
              <p className="text-base font-semibold text-zinc-900">
                {thaiScope === 'thai-journals'
                  ? 'ไม่พบบทความในวารสารไทยที่ตรงคำค้นนี้บน OpenAlex'
                  : 'ไม่พบงานวิจัยไทยที่ตรงคำค้นนี้บน OpenAlex'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {thaiScope === 'thai-journals' && (
                  <button
                    type="button"
                    data-testid="thai-recovery-switch-researchers"
                    onClick={() => {
                      setThaiScope('thai-researchers')
                      setTciFilter('all')
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
                  >
                    ลองค้นใน "นักวิจัยไทย (รวมวารสารนอก)"
                  </button>
                )}
                {tciFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setTciFilter('all')}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-stone-100 cursor-pointer"
                  >
                    แสดงทุกกลุ่ม TCI
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPapers.map((paper) => (
                <PaperCard
                  key={paper.id}
                  paper={paper}
                  highlightTerms={highlightTerms}
                />
              ))}
            </div>
          )}

          {!loading && !error && totalCount > DEFAULT_PER_PAGE && (
            <nav
              aria-label="แบ่งหน้างานวิจัยไทย"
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
