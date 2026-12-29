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
import { THAI_FORENSIC_JOURNALS } from '../data/thaiForensicJournals'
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
} from '../types/paper'
import { copyToClipboard } from '../utils/clipboard'
import { filterPapersByTciTier } from '../utils/issn'
import {
  clearRecentSearches,
  type KeywordTag,
  loadRecentSearches,
  mergeTagsWithPendingInput,
  type RecentSearchEntry,
  removeRecentSearch,
  saveRecentSearch,
  type SearchOperator,
  splitPositiveAndExclude,
} from '../utils/keywords'
import {
  buildExternalEngineQuery,
  buildThaiMultiOpenAlexQuery,
} from '../utils/queryBuilder'
import { buildThaiQuickLaunchUrls, sanitizeExternalUrl } from '../utils/url'
import { ErrorState } from './ErrorState'
import { KeywordSearchBar } from './KeywordSearchBar'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'
import { PrivacyBanner } from './PrivacyBanner'

interface ThaiTabProps {
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
}

export function ThaiTab({ scimagoIndex, tciIndex }: ThaiTabProps) {
  // Draft search state (EMPTY by default -> 0 auto-fetch on initial load)
  const [draftTags, setDraftTags] = useState<KeywordTag[]>([])
  const [inputValue, setInputValue] = useState('')
  const [operator, setOperator] = useState<SearchOperator>('AND')

  // Active committed search state
  const [submittedTags, setSubmittedTags] = useState<KeywordTag[]>([])
  const [hasSearched, setHasSearched] = useState(false)

  const [copiedQuery, setCopiedQuery] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)

  // Live OpenAlex TH filters & sort (default: Newest -> Oldest)
  const [tciFilter, setTciFilter] = useState<TciFilterOption>('all')
  const [sort, setSort] = useState<SortOption>('newest')

  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(() =>
    loadRecentSearches('th'),
  )

  const [papers, setPapers] = useState<PaperItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  // Live preview tags for external launchers (includes uncommitted input if user is typing)
  const previewTags = useMemo(
    () => mergeTagsWithPendingInput(draftTags, inputValue),
    [draftTags, inputValue],
  )
  const previewPositive = useMemo(
    () => splitPositiveAndExclude(previewTags).positive,
    [previewTags],
  )
  const externalQueryString = useMemo(
    () => buildExternalEngineQuery(previewTags, operator),
    [previewTags, operator],
  )
  const quickLinks = useMemo(
    () => buildThaiQuickLaunchUrls(externalQueryString),
    [externalQueryString],
  )

  const activePositiveTerms = useMemo(
    () => splitPositiveAndExclude(submittedTags).positive,
    [submittedTags],
  )

  const builtThaiQuery = useMemo(
    () => buildThaiMultiOpenAlexQuery(submittedTags, operator, sort),
    [submittedTags, operator, sort],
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
    if (!hasSearched || !builtThaiQuery.searchQuery || builtThaiQuery.isExcludeOnly) {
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
            message: 'ไม่สามารถโหลดงานวิจัยไทยที่มี DOI จาก OpenAlex ได้ กรุณาลองใหม่อีกครั้ง',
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
    setRecentSearches(saveRecentSearch('th', tagsToRun, nextOp))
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

  const handleCopyQuery = async () => {
    if (!externalQueryString) {
      return
    }
    await copyToClipboard(externalQueryString)
    setCopiedQuery(true)
    window.setTimeout(() => setCopiedQuery(false), 2000)
  }

  const showManyTagsThaiTip = operator === 'AND' && previewPositive.length > 3
  const totalPages = Math.max(1, Math.min(100, Math.ceil(totalCount / DEFAULT_PER_PAGE)))

  return (
    <section aria-label="ค้นหาเปเปอร์ไทยและวิทยานิพนธ์" className="space-y-5">
      {/* Search-Engine-First Hero Box or Pinned Top Search Box */}
      <div
        data-testid={hasSearched ? 'thai-active-search-bar' : 'thai-hero-search'}
        className={`rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4 ${
          !hasSearched ? 'mx-auto max-w-4xl my-2 sm:my-6' : ''
        }`}
      >
        {!hasSearched && (
          <div className="text-center space-y-1.5 pb-1">
            <h2 className="text-xl sm:text-2xl font-bold text-zinc-900">
              ค้นหาเปเปอร์ไทย &amp; วิทยานิพนธ์ (ThaiJO / ThaiLIS / OpenAlex TH)
            </h2>
            <p className="text-sm sm:text-base text-zinc-600">
              ผสมคำค้นภาษาไทยและอังกฤษได้อิสระในช่องเดียว พร้อมปุ่มเปิดค้นหาใน ThaiJO, ThaiLIS และ Google Scholar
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
          lang="th"
          starterChips={TH_STARTER_CHIPS}
          bankGroups={TH_KEYWORD_BANK_GROUPS}
          placeholder="พิมพ์คำค้นไทยหรืออังกฤษ เช่น ดีเอ็นเอสัมผัส, Touch DNA, STR (กด Enter หรือ ,)..."
          heroMode={!hasSearched}
          testIdPrefix="thai"
        />

        <PrivacyBanner />

        {/* Gentle Thai database tip when > 3 positive tags in AND mode */}
        {showManyTagsThaiTip && (
          <div
            data-testid="thai-many-tags-tip"
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-zinc-900"
          >
            <p className="min-w-0 break-words">
              คำแนะนำ: ฐานข้อมูลไทยมักมีบทความตรงครบหลายคำน้อย ลองใช้ 2–3 คำหลัก หรือสลับเป็นโหมด OR
            </p>
            <button
              type="button"
              onClick={() => setOperator('OR')}
              className="inline-flex min-h-[38px] items-center rounded-lg bg-zinc-900 px-3 py-1 text-sm font-semibold text-amber-300 transition hover:bg-zinc-800 cursor-pointer"
            >
              สลับเป็นโหมด OR
            </button>
          </div>
        )}

        {/* Compact External Search Launch Bar (shown whenever 1+ positive keyword exists) */}
        {externalQueryString && (
          <div
            data-testid="thai-quick-actions"
            className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <a
                href={quickLinks.thaijoSearch}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition hover:bg-zinc-800"
              >
                <ExternalLink className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                ค้นใน ThaiJO
              </a>

              <a
                href={quickLinks.thailisSearch}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-200 px-4 py-2.5 text-[15px] font-semibold text-zinc-950 shadow-xs transition hover:bg-amber-300"
              >
                <GraduationCap className="h-4 w-4 shrink-0 text-zinc-900" aria-hidden="true" />
                ค้นใน ThaiLIS (วิทยานิพนธ์)
              </a>

              <a
                href={quickLinks.googleScholarTh}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-[15px] font-semibold text-zinc-900 shadow-xs transition hover:bg-stone-100"
              >
                <ExternalLink className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden="true" />
                Google Scholar (ไทย)
              </a>

              <button
                type="button"
                onClick={handleCopyQuery}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-stone-100 px-4 py-2.5 text-[15px] font-semibold text-zinc-900 transition hover:bg-stone-200 cursor-pointer"
              >
                {copiedQuery ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    คัดลอกคำค้นแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    คัดลอกคำค้น
                  </>
                )}
              </button>
            </div>

            <div className="flex items-start gap-2 text-sm text-zinc-700 leading-relaxed">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="min-w-0 break-words">
                {THAI_LIBRARY_NOTE}{' '}
                <a
                  href={quickLinks.thailisPortal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-zinc-900 underline decoration-amber-500 hover:text-amber-800"
                >
                  เปิดหน้าสืบค้น ThaiLIS TDC
                </a>
              </p>
            </div>
          </div>
        )}

        {/* Empty Home State: Example Combos & Recent Searches */}
        {!hasSearched && (
          <div className="space-y-4 border-t border-zinc-100 pt-4">
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                ตัวอย่างการค้นหาหลายคำ (คลิกเพื่อค้นหาทันที):
              </p>
              <div className="flex flex-wrap gap-2">
                {TH_EXAMPLE_COMBOS.map((combo, idx) => (
                  <button
                    key={combo.label}
                    type="button"
                    data-testid={`thai-example-combo-${idx + 1}`}
                    onClick={() => handleRunExampleCombo(combo.tags)}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
                  >
                    {combo.label}
                  </button>
                ))}
              </div>
            </div>

            {recentSearches.length > 0 && (
              <div data-testid="thai-recent-searches" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
                    <Clock className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                    การค้นหาล่าสุดของคุณ:
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches('th')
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
                          setRecentSearches(removeRecentSearch('th', entry.id))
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
      </div>

      {/* Collapsible ThaiJO Forensic & SUT Journal Directory (always accessible) */}
      <div
        className={`rounded-2xl border border-zinc-200 bg-white shadow-xs overflow-hidden ${
          !hasSearched ? 'mx-auto max-w-4xl' : ''
        }`}
      >
        <button
          type="button"
          data-testid="thaijo-directory-toggle"
          onClick={() => setDirectoryOpen((prev) => !prev)}
          aria-expanded={directoryOpen}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3.5 sm:px-6 text-left transition hover:bg-amber-50/50 cursor-pointer"
        >
          <span className="flex items-center gap-2.5 text-base font-bold text-zinc-900">
            <BookOpen className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
            รวมลิงก์วารสารนิติวิทยาศาสตร์ไทยบน ThaiJO ({THAI_FORENSIC_JOURNALS.length} วารสาร)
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
            className="border-t border-zinc-200 bg-[#FAFAF8] p-4 sm:p-5"
          >
            <p className="mb-3 text-sm sm:text-[15px] text-zinc-700 leading-relaxed">
              วารสารภาษาไทยด้านนิติวิทยาศาสตร์ นิติเวชศาสตร์ อาชญาวิทยา วิทยาศาสตร์การแพทย์ และ มทส. สำหรับเปิดอ่านหรือค้นหาโดยตรงบน ThaiJO
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {THAI_FORENSIC_JOURNALS.map((journal) => {
                const safeHref = sanitizeExternalUrl(journal.url)
                if (!safeHref) {
                  return null
                }
                return (
                  <a
                    key={journal.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-amber-400 hover:shadow-xs"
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
                    <p className="mt-2 text-sm text-zinc-700 leading-relaxed">
                      {journal.focusNote}
                    </p>
                  </a>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Live Thai Research Feed (OpenAlex TH + TCI Badges) — Rendered ONLY after user searches */}
      {hasSearched && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-zinc-900">
                งานวิจัยไทยที่มี DOI (OpenAlex TH + TCI Badges)
              </h2>
              <p className="mt-1 text-sm sm:text-base text-zinc-600 leading-relaxed">
                บทความจากสถาบันในประเทศไทย (country_code:TH) พร้อมป้ายวารสาร TCI
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-2" role="group" aria-label="กรองระดับวารสาร TCI">
                {(['all', 'TCI กลุ่ม 1', 'TCI กลุ่ม 2'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTciFilter(tier)}
                    className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                      tciFilter === tier
                        ? 'border-zinc-900 bg-zinc-900 text-amber-300'
                        : 'border-zinc-200 bg-white text-zinc-800 hover:bg-amber-50'
                    }`}
                  >
                    {tier === 'all' ? 'ทั้งหมด' : tier}
                  </button>
                ))}
              </div>

              <label htmlFor="thai-sort-select" className="sr-only">
                เรียงลำดับงานวิจัยไทย
              </label>
              <select
                id="thai-sort-select"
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

          <div className="text-sm sm:text-[15px] text-zinc-700">
            {loading ? (
              <span>กำลังโหลดงานวิจัยไทยจาก OpenAlex...</span>
            ) : (
              <span>
                พบงานวิจัยจากสถาบันไทยทั้งหมด{' '}
                <strong className="font-semibold text-zinc-900">
                  {totalCount.toLocaleString()}
                </strong>{' '}
                รายการ (แสดง {filteredPapers.length} จาก {papers.length} รายการในหน้านี้)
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
              className="rounded-xl border border-dashed border-zinc-300 bg-[#FAFAF8] p-7 text-center space-y-2"
            >
              <p className="text-base font-semibold text-zinc-900">
                ไม่พบงานวิจัยไทยที่มี DOI ตรงกับคำค้นนี้ใน OpenAlex
              </p>
              <p className="text-sm sm:text-base text-zinc-600">
                ลองใช้ปุ่ม “ค้นใน ThaiJO” หรือ “ค้นใน ThaiLIS (วิทยานิพนธ์)” ด้านบน หรือเปลี่ยนเป็นโหมด OR / ใช้คำภาษาอังกฤษ
              </p>
              {operator === 'AND' && activePositiveTerms.length >= 2 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setOperator('OR')}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-400 bg-amber-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-200 cursor-pointer"
                  >
                    ลองเปลี่ยนเป็นโหมด OR (มีคำใดคำหนึ่ง)
                  </button>
                </div>
              )}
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

          {!loading && !error && totalCount > DEFAULT_PER_PAGE && (
            <nav
              aria-label="แบ่งหน้างานวิจัยไทย"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3"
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
      )}
    </section>
  )
}
