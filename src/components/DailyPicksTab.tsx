import { BookMarked, Calendar, Globe2, RefreshCw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fetchDailyPicks } from '../services/dailyPicks'
import { OpenAlexError } from '../services/openalex'
import type {
  DailyPicksResponse,
  ScimagoDataset,
  ScimagoJournal,
  TciJournal,
} from '../types/paper'
import { formatThaiDateFromISO, getBangkokDateISO } from '../utils/dailyRanking'
import { ErrorState } from './ErrorState'
import { LoadingSkeleton } from './LoadingSkeleton'
import { PaperCard } from './PaperCard'

type DailyFilter = 'all' | 'en' | 'th'

interface DailyPicksTabProps {
  scimagoDataset: ScimagoDataset | null
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  onExploreKeyword: (targetTab: 'international' | 'thai', keyword: string) => void
}

export function DailyPicksTab({
  scimagoDataset,
  scimagoIndex,
  tciIndex,
  onExploreKeyword,
}: DailyPicksTabProps) {
  const [filter, setFilter] = useState<DailyFilter>('all')
  const [data, setData] = useState<DailyPicksResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  )
  const [retryCounter, setRetryCounter] = useState(0)
  const lastRetryRef = useRef(0)

  const datasetRefs = useRef({ scimagoDataset, scimagoIndex, tciIndex })
  useEffect(() => {
    datasetRefs.current = { scimagoDataset, scimagoIndex, tciIndex }
  }, [scimagoDataset, scimagoIndex, tciIndex])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const isManualRetry = retryCounter !== lastRetryRef.current
    lastRetryRef.current = retryCounter

    const run = async () => {
      setLoading(true)
      setError(null)
      try {
        const result = await fetchDailyPicks({
          scimagoDataset: datasetRefs.current.scimagoDataset,
          scimagoIndex: datasetRefs.current.scimagoIndex,
          tciIndex: datasetRefs.current.tciIndex,
          signal: controller.signal,
          forceRefresh: isManualRetry,
          bypassCache: isManualRetry,
        })
        if (!active) {
          return
        }
        setData(result.data)
      } catch (err) {
        if (!active) {
          return
        }
        if (
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return
        }
        if (err instanceof OpenAlexError) {
          setError({ message: err.message, isRateLimit: err.isRateLimit })
        } else {
          setError({
            message: 'ไม่สามารถโหลดรายการแนะนำวันนี้ได้ กรุณาลองใหม่อีกครั้ง',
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
  }, [retryCounter])

  const displayDateTH = data?.dateTH ?? formatThaiDateFromISO(getBangkokDateISO())
  const enPapers = data?.enPapers ?? []
  const thPapers = data?.thPapers ?? []
  const enCount = enPapers.length
  const thCount = thPapers.length
  const totalCount = enCount + thCount
  const showCounts = !loading && !error && data !== null && totalCount > 0
  const isFallbackSource = !loading && !error && data?.source === 'fallback'

  const showEn = filter === 'all' || filter === 'en'
  const showTh = filter === 'all' || filter === 'th'

  return (
    <section aria-label="เปเปอร์แนะนำวันนี้" className="space-y-5">
      {/* Compact Top Strip: Bangkok Date + 1-Line Subtitle + Filter Pills */}
      <div
        data-testid="daily-picks-header"
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 shadow-xs space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-800">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2
                data-testid="daily-picks-date-heading"
                className="text-lg sm:text-xl font-bold text-zinc-900 leading-snug break-words"
              >
                คัดสรรประจำวันที่ {displayDateTH}
              </h2>
            </div>
            <p className="text-sm sm:text-[15px] text-zinc-600 leading-relaxed break-words">
              คัดจากวารสาร Q1–Q2 / TCI · งานใหม่ · อ้างอิงสูง
            </p>
          </div>
        </div>

        {/* Compact Filter Pills */}
        <div
          role="group"
          aria-label="กรองรายการแนะนำวันนี้"
          className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3"
        >
          <button
            type="button"
            data-testid="daily-filter-all"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
              filter === 'all'
                ? 'border-zinc-900 bg-zinc-900 text-amber-300 shadow-xs'
                : 'border-zinc-200 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{showCounts ? `ทั้งหมด (${totalCount})` : 'ทั้งหมด'}</span>
          </button>

          <button
            type="button"
            data-testid="daily-filter-en"
            aria-pressed={filter === 'en'}
            onClick={() => setFilter('en')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
              filter === 'en'
                ? 'border-zinc-900 bg-zinc-900 text-amber-300 shadow-xs'
                : 'border-zinc-200 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
            }`}
          >
            <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{showCounts ? `ต่างประเทศ (${enCount})` : 'ต่างประเทศ'}</span>
          </button>

          <button
            type="button"
            data-testid="daily-filter-th"
            aria-pressed={filter === 'th'}
            onClick={() => setFilter('th')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
              filter === 'th'
                ? 'border-zinc-900 bg-zinc-900 text-amber-300 shadow-xs'
                : 'border-zinc-200 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
            }`}
          >
            <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{showCounts ? `ไทย (${thCount})` : 'ไทย'}</span>
          </button>
        </div>

        {/* Calm 1-line amber notice when serving verified fallback picks */}
        {isFallbackSource && (
          <div
            data-testid="daily-picks-fallback-notice"
            role="status"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/90 px-3.5 py-2 text-sm text-amber-950"
          >
            <p className="min-w-0 font-medium leading-snug break-words">
              แสดงรายการคัดสรรสำรองชั่วคราว — แตะรีเฟรชเพื่อดึงข้อมูลสด
            </p>
            <button
              type="button"
              data-testid="daily-picks-refresh-btn"
              onClick={() => setRetryCounter((prev) => prev + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>รีเฟรช</span>
            </button>
          </div>
        )}
      </div>

      {/* Loading / Error / Sections */}
      {loading ? (
        <LoadingSkeleton count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isRateLimit={error.isRateLimit}
          onRetry={() => setRetryCounter((prev) => prev + 1)}
        />
      ) : (
        <div className="space-y-6">
          {showEn && (
            <div data-testid="daily-section-en" className="space-y-3.5">
              <div className="flex items-center gap-2 px-1">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-amber-400">
                  <Globe2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-lg font-bold text-zinc-900">
                  เปเปอร์ต่างประเทศแนะนำ ({enPapers.length})
                </h3>
              </div>

              {enPapers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-zinc-700">
                  ไม่พบรายการเปเปอร์ต่างประเทศแนะนำในขณะนี้
                </div>
              ) : (
                <div className="space-y-3.5">
                  {enPapers.map((paper) => (
                    <PaperCard
                      key={paper.id}
                      paper={paper}
                      dailyHighlight={{
                        matchedKeyword: paper.matchedKeyword,
                        highlightReason: paper.highlightReason,
                        onKeywordClick: (keyword) =>
                          onExploreKeyword('international', keyword),
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {showTh && (
            <div data-testid="daily-section-th" className="space-y-3.5">
              <div className="space-y-0.5 px-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-zinc-950">
                    <BookMarked className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-bold text-zinc-900">
                    เปเปอร์ไทยแนะนำ ({thPapers.length})
                  </h3>
                </div>
                <p
                  data-testid="daily-section-th-subtitle"
                  className="pl-9 text-sm text-zinc-600 leading-relaxed break-words"
                >
                  ภาษาไทยจาก ThaiJO 3 เรื่อง · งานวิจัยไทยน่าสนใจ 2 เรื่อง
                </p>
              </div>

              {thPapers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-zinc-700">
                  ไม่พบรายการเปเปอร์ไทยแนะนำในขณะนี้
                </div>
              ) : (
                <div className="space-y-3.5">
                  {thPapers.map((paper) => (
                    <PaperCard
                      key={paper.id}
                      paper={paper}
                      dailyHighlight={{
                        matchedKeyword: paper.matchedKeyword,
                        highlightReason: paper.highlightReason,
                        onKeywordClick: (keyword) => onExploreKeyword('thai', keyword),
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
