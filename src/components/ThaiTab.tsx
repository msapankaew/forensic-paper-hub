import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  GraduationCap,
  Info,
  Library,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { THAI_LIBRARY_NOTE, THAI_TOPIC_GROUPS } from '../data/presets'
import { THAI_FORENSIC_JOURNALS } from '../data/thaiForensicJournals'
import { useDebounce } from '../hooks/useDebounce'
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
import { buildThaiOpenAlexQuery } from '../utils/queryBuilder'
import { buildThaiQuickLaunchUrls, sanitizeExternalUrl } from '../utils/url'
import { ErrorState } from './ErrorState'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'
import { PrivacyBanner } from './PrivacyBanner'

interface ThaiTabProps {
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
}

export function ThaiTab({ scimagoIndex, tciIndex }: ThaiTabProps) {
  const [activeTopicId, setActiveTopicId] = useState<string>(THAI_TOPIC_GROUPS[0].id)
  const [keyword, setKeyword] = useState('ดีเอ็นเอสัมผัส')
  const [copiedKeyword, setCopiedKeyword] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)

  // Step 3: Live OpenAlex TH research feed (default sort: Newest -> Oldest)
  const [thDoiQuery, setThDoiQuery] = useState('')
  const debouncedThDoiQuery = useDebounce(thDoiQuery, 500)
  const [tciFilter, setTciFilter] = useState<TciFilterOption>('all')
  const [sort, setSort] = useState<SortOption>('newest')

  const [papers, setPapers] = useState<PaperItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  const activeTopic = useMemo(
    () =>
      THAI_TOPIC_GROUPS.find((g) => g.id === activeTopicId) ?? THAI_TOPIC_GROUPS[0],
    [activeTopicId],
  )

  const quickLinks = useMemo(() => buildThaiQuickLaunchUrls(keyword), [keyword])

  const builtThaiQuery = useMemo(
    () => buildThaiOpenAlexQuery(debouncedThDoiQuery, sort),
    [debouncedThDoiQuery, sort],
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

  useEffect(() => {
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
  }, [builtThaiQuery, page, retryCounter, scimagoIndex, tciIndex])

  const filteredPapers = useMemo(
    () => filterPapersByTciTier(papers, tciFilter),
    [papers, tciFilter],
  )

  const handleCopyKeyword = async () => {
    const trimmed = keyword.trim()
    if (!trimmed) {
      return
    }
    await copyToClipboard(trimmed)
    setCopiedKeyword(true)
    window.setTimeout(() => setCopiedKeyword(false), 2000)
  }

  const totalPages = Math.max(1, Math.min(100, Math.ceil(totalCount / DEFAULT_PER_PAGE)))

  return (
    <section aria-label="ค้นหาเปเปอร์ไทยและวิทยานิพนธ์" className="space-y-5">
      {/* STEP 1 & STEP 2: Streamlined Search Box + Single-Topic Chips + Compact External Search Bar */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg sm:text-xl font-bold text-zinc-900">
            <Library className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
            ค้นหาเปเปอร์ไทย &amp; วิทยานิพนธ์ (ThaiJO / ThaiLIS)
          </h2>
          <p className="mt-1 text-sm sm:text-base text-zinc-600 leading-relaxed">
            เลือก 1 หัวข้อด้านล่างเพื่อดูคำค้นเฉพาะทาง หรือพิมพ์คำค้นเอง แล้วกดเปิดค้นหาบนฐานข้อมูลสาธารณะ
          </p>
        </div>

        {/* Step 1: Search Input + Privacy Banner */}
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="thai-quick-search-input"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="พิมพ์คำค้นภาษาไทยหรืออังกฤษ เช่น ดีเอ็นเอสัมผัส, รอยลายนิ้วมือแฝง, Touch DNA..."
              className="min-h-[48px] w-full rounded-xl border border-zinc-300 bg-[#FAFAF8] pl-11 pr-10 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 transition focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                aria-label="ล้างคำค้นภาษาไทย"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <PrivacyBanner />
        </div>

        {/* Step 1b: 6 Clean Topic Tabs/Pills -> Expands ONLY active topic's 4-6 chips */}
        <div className="space-y-3">
          <div
            role="tablist"
            aria-label="เลือกหัวข้อคำค้นภาษาไทย 6 ด้าน"
            className="flex flex-wrap gap-2"
          >
            {THAI_TOPIC_GROUPS.map((group) => {
              const isActive = group.id === activeTopic.id
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`thai-topic-pill-${group.number}`}
                  onClick={() => setActiveTopicId(group.id)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                    isActive
                      ? 'border-zinc-900 bg-zinc-900 text-amber-300 shadow-xs'
                      : 'border-zinc-200 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
                  }`}
                >
                  {group.number}. {group.title}
                </button>
              )
            })}
          </div>

          {/* ONLY the active topic's 4-6 keyword chips */}
          <div
            data-testid="thai-active-topic-chips"
            className="rounded-xl border border-amber-300/80 bg-amber-50/50 p-4 space-y-2.5"
          >
            <p className="text-sm sm:text-[15px] font-semibold text-zinc-900">
              คำค้นแนะนำ — {activeTopic.number}. {activeTopic.thaiSubtitle}
            </p>
            <div className="flex flex-wrap gap-2">
              {activeTopic.keywords.map((kw) => {
                const isSelected = keyword.trim() === kw
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setKeyword(kw)}
                    className={`min-h-[42px] rounded-full border px-4 py-1.5 text-sm sm:text-[15px] font-medium transition cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-200 text-zinc-950 font-semibold'
                        : 'border-zinc-300 bg-white text-zinc-800 hover:border-amber-400 hover:bg-amber-100/70'
                    }`}
                  >
                    {kw}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Step 2: Compact External Search Bar */}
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
              onClick={handleCopyKeyword}
              disabled={!keyword.trim()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-stone-100 px-4 py-2.5 text-[15px] font-semibold text-zinc-900 transition hover:bg-stone-200 disabled:opacity-50 cursor-pointer"
            >
              {copiedKeyword ? (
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
      </div>

      {/* Collapsible ThaiJO Forensic & SUT Journal Directory */}
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-xs overflow-hidden">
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

      {/* STEP 3: Live Thai Research Feed (OpenAlex TH + TCI Badges) */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-zinc-900">
              งานวิจัยไทยที่มี DOI (OpenAlex TH + TCI Badges)
            </h2>
            <p className="mt-1 text-sm sm:text-base text-zinc-600 leading-relaxed">
              บทความจากสถาบันในประเทศไทย (country_code:TH) เรียงปีล่าสุดก่อน พร้อมป้ายวารสาร TCI
            </p>
          </div>

          {/* Simple 3-button TCI Filter */}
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
        </div>

        {/* Search filter + Sort selector for OpenAlex TH */}
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="thai-doi-search-input"
              type="search"
              value={thDoiQuery}
              onChange={(e) => setThDoiQuery(e.target.value)}
              placeholder="กรองงานวิจัยไทยที่มี DOI (เช่น STR, wildlife, shedder, Thailand)..."
              className="min-h-[46px] w-full rounded-xl border border-zinc-300 bg-[#FAFAF8] pl-11 pr-4 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <label htmlFor="thai-sort-select" className="sr-only">
            เรียงลำดับงานวิจัยไทย
          </label>
          <select
            id="thai-sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="min-h-[46px] w-full sm:w-auto rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm sm:text-[15px] font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="newest">ใหม่ล่าสุด → เก่าสุด</option>
            <option value="relevance">ความเกี่ยวข้อง (Relevance)</option>
            <option value="cited">อ้างอิงสูงสุด (Most Cited)</option>
          </select>
        </div>

        {/* Status Count */}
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

        {/* Results */}
        {loading ? (
          <LoadingSkeleton count={3} />
        ) : error ? (
          <ErrorState
            message={error.message}
            isRateLimit={error.isRateLimit}
            onRetry={() => setRetryCounter((prev) => prev + 1)}
          />
        ) : filteredPapers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-[#FAFAF8] p-7 text-center">
            <p className="text-base font-semibold text-zinc-900">
              ไม่พบงานวิจัยไทยที่ตรงกับตัวกรองในหน้านี้
            </p>
            <p className="mt-1.5 text-sm sm:text-base text-zinc-600">
              ลองเลือกตัวกรอง TCI เป็น “ทั้งหมด” หรือเปิดดูวารสารไทยโดยตรงจากกล่องรวมลิงก์ ThaiJO ด้านบน
            </p>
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
    </section>
  )
}
