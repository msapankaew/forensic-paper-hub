import {
  Check,
  ChevronLeft,
  ChevronRight,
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
import { useDebounce } from '../hooks/useDebounce'
import {
  DEFAULT_PER_PAGE,
  OpenAlexError,
  searchOpenAlexWorks,
} from '../services/openalex'
import type {
  PaperItem,
  ScimagoJournal,
  TciFilterOption,
  TciJournal,
} from '../types/paper'
import { copyToClipboard } from '../utils/clipboard'
import { filterPapersByTciTier } from '../utils/issn'
import { buildThaiOpenAlexQuery } from '../utils/queryBuilder'
import { buildThaiQuickLaunchUrls } from '../utils/url'
import { ErrorState } from './ErrorState'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'
import { PrivacyBanner } from './PrivacyBanner'

interface ThaiTabProps {
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
}

export function ThaiTab({ scimagoIndex, tciIndex }: ThaiTabProps) {
  const [keyword, setKeyword] = useState('ดีเอ็นเอสัมผัส')
  const [copiedKeyword, setCopiedKeyword] = useState(false)

  // Part B: OpenAlex TH search state
  const [thDoiQuery, setThDoiQuery] = useState('')
  const debouncedThDoiQuery = useDebounce(thDoiQuery, 500)
  const [tciFilter, setTciFilter] = useState<TciFilterOption>('all')

  const [papers, setPapers] = useState<PaperItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  const quickLinks = useMemo(() => buildThaiQuickLaunchUrls(keyword), [keyword])

  const builtThaiQuery = useMemo(
    () => buildThaiOpenAlexQuery(debouncedThDoiQuery),
    [debouncedThDoiQuery],
  )

  const querySignature = `${builtThaiQuery.searchQuery}|${builtThaiQuery.filters.join(',')}`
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
    <section aria-label="ค้นหาเปเปอร์ไทยและวิทยานิพนธ์" className="space-y-6">
      {/* PART A: Thai Quick-Launch Search (No Scraping) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
        <div>
          <h2 className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900">
            <Library className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
            ส่วนที่ 1: ค้นหาด่วนใน ThaiJO / ThaiLIS / Google Scholar (ไทย)
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            เลือกคำค้นด้านนิติพันธุศาสตร์จาก 6 กลุ่มหัวข้อ หรือพิมพ์คำค้นภาษาไทย/อังกฤษเอง เพื่อเปิดค้นหาบนฐานข้อมูลสาธารณะโดยตรง
          </p>
        </div>

        {/* Keyword Input */}
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="thai-quick-search-input"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="พิมพ์คำค้นภาษาไทยหรืออังกฤษ เช่น ดีเอ็นเอสัมผัส, รอยลายนิ้วมือแฝง, Touch DNA..."
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                aria-label="ล้างคำค้นภาษาไทย"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <PrivacyBanner />
        </div>

        {/* 4 Clean Action Buttons */}
        <div
          data-testid="thai-quick-actions"
          className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="text-slate-600">
              คำค้นที่เลือก:{' '}
              <strong className="font-semibold text-slate-900">
                {keyword.trim() || '(กรุณาระบุคำค้น)'}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* 1. ThaiJO */}
            <div className="flex flex-col gap-1">
              <a
                href={quickLinks.thaijoSearch}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F2942] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#173a5c]"
              >
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                ค้นใน ThaiJO
              </a>
              <a
                href={quickLinks.thaijoPortal}
                target="_blank"
                rel="noopener noreferrer"
                className="text-center text-[11px] font-medium text-slate-500 hover:text-teal-800 hover:underline"
              >
                เปิดหน้าเว็บหลัก ThaiJO →
              </a>
            </div>

            {/* 2. ThaiLIS */}
            <div className="flex flex-col gap-1">
              <a
                href={quickLinks.thailisSearch}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
              >
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                ค้นใน ThaiLIS (วิทยานิพนธ์)
              </a>
              <a
                href={quickLinks.thailisPortal}
                target="_blank"
                rel="noopener noreferrer"
                className="text-center text-[11px] font-medium text-slate-500 hover:text-teal-800 hover:underline"
              >
                เปิดหน้าสืบค้น ThaiLIS TDC →
              </a>
            </div>

            {/* 3. Google Scholar (TH) */}
            <div className="flex flex-col gap-1">
              <a
                href={quickLinks.googleScholarTh}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100"
              >
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                ค้นใน Google Scholar (ไทย)
              </a>
              <span className="text-center text-[11px] text-slate-400">
                แสดงผลภาษาไทยและสากล
              </span>
            </div>

            {/* 4. Copy Keyword */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={handleCopyKeyword}
                disabled={!keyword.trim()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-teal-900 transition hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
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
              <span className="text-center text-[11px] text-slate-400">
                วางในระบบห้องสมุดมหาวิทยาลัย
              </span>
            </div>
          </div>

          {/* Thai Library Access Note */}
          <div className="flex items-start gap-2 rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs text-sky-950 leading-relaxed">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
            <p className="min-w-0 break-words">{THAI_LIBRARY_NOTE}</p>
          </div>
        </div>

        {/* 6 Groups of Clickable Thai & Transliterated Keyword Chips */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {THAI_TOPIC_GROUPS.map((group) => (
            <div
              key={group.id}
              data-testid={`thai-topic-group-${group.number}`}
              className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5"
            >
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                {group.number}. {group.title}
              </h3>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500">
                {group.thaiSubtitle}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {group.keywords.map((kw) => {
                  const isActive = keyword.trim() === kw
                  return (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => setKeyword(kw)}
                      className={`min-h-[38px] rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                        isActive
                          ? 'border-[#0F2942] bg-[#0F2942] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-teal-600/60 hover:bg-teal-50/50'
                      }`}
                    >
                      {kw}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PART B: งานวิจัยไทยที่มี DOI (OpenAlex TH + TCI Badges) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              ส่วนที่ 2: งานวิจัยไทยที่มี DOI (OpenAlex TH + TCI Badges)
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              ดึงข้อมูลงานวิจัยจากสถาบันในประเทศไทย (country_code:TH) ที่เกี่ยวข้องกับนิติวิทยาศาสตร์และดีเอ็นเอ พร้อมระบุสถานะวารสาร TCI
            </p>
          </div>

          {/* TCI Tier Filter Toggle */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="กรองระดับวารสาร TCI">
            {(['all', 'TCI กลุ่ม 1', 'TCI กลุ่ม 2'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTciFilter(tier)}
                className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                  tciFilter === tier
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tier === 'all' ? 'ทั้งหมด' : tier}
              </button>
            ))}
          </div>
        </div>

        {/* Optional search filter for OpenAlex TH */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="thai-doi-search-input"
              type="search"
              value={thDoiQuery}
              onChange={(e) => setThDoiQuery(e.target.value)}
              placeholder="กรองงานวิจัยไทยที่มี DOI เพิ่มเติม (เช่น STR, wildlife, shedder, Thai population)..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          {keyword.trim() && (
            <button
              type="button"
              onClick={() => setThDoiQuery(keyword.trim())}
              className="min-h-[44px] shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              ใช้คำค้นจากส่วนที่ 1
            </button>
          )}
        </div>

        {/* Status Count */}
        <div className="text-xs sm:text-sm text-slate-600">
          {loading ? (
            <span>กำลังโหลดงานวิจัยไทยจาก OpenAlex...</span>
          ) : (
            <span>
              พบงานวิจัยจากสถาบันไทยทั้งหมด{' '}
              <strong className="font-semibold text-slate-900">
                {totalCount.toLocaleString()}
              </strong>{' '}
              รายการ (แสดง {filteredPapers.length} รายการในหน้านี้)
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
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-7 text-center">
            <p className="text-sm font-semibold text-slate-800">
              ไม่พบงานวิจัยไทยที่ตรงกับตัวกรองในหน้านี้
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              ลองเลือกตัวกรอง TCI เป็น “ทั้งหมด” หรือปรับคำค้นเป็นคำภาษาอังกฤษทางนิติวิทยาศาสตร์
            </p>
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
            aria-label="แบ่งหน้างานวิจัยไทย"
            className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3"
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
    </section>
  )
}
