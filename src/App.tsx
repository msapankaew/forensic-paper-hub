import { BookMarked, Fingerprint, Globe2, RefreshCw, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DailyPicksTab } from './components/DailyPicksTab'
import { InternationalTab } from './components/InternationalTab'
import { ThaiTab } from './components/ThaiTab'
import { useVersionCheck } from './hooks/useVersionCheck'
import { pruneStaleBuildCaches } from './services/cache'
import { loadJournalDatasets } from './services/openalex'
import type { ScimagoDataset, TciDataset } from './types/paper'
import { buildScimagoIndex, buildTciIndex } from './utils/issn'

type ActiveTab = 'daily' | 'international' | 'thai'

interface PendingTabSearch {
  tab: 'international' | 'thai'
  query: string
  token: number
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('daily')
  const [pendingSearch, setPendingSearch] = useState<PendingTabSearch | null>(null)
  const searchTokenRef = useRef(0)
  const [scimagoDataset, setScimagoDataset] = useState<ScimagoDataset | null>(null)
  const [tciDataset, setTciDataset] = useState<TciDataset | null>(null)
  const updateAvailable = useVersionCheck()

  useEffect(() => {
    pruneStaleBuildCaches()

    let mounted = true
    loadJournalDatasets()
      .then(({ scimago, tci }) => {
        if (!mounted) {
          return
        }
        setScimagoDataset(scimago)
        setTciDataset(tci)
      })
      .catch(() => {
        // Datasets are optional enhancement; search remains functional even if static JSON fails
      })
    return () => {
      mounted = false
    }
  }, [])

  const scimagoIndex = useMemo(
    () => buildScimagoIndex(scimagoDataset),
    [scimagoDataset],
  )
  const tciIndex = useMemo(() => buildTciIndex(tciDataset), [tciDataset])

  const handleExploreKeyword = useCallback(
    (targetTab: 'international' | 'thai', keyword: string) => {
      const cleaned = keyword.trim()
      if (!cleaned) {
        return
      }
      searchTokenRef.current += 1
      setPendingSearch({
        tab: targetTab,
        query: cleaned,
        token: searchTokenRef.current,
      })
      setActiveTab(targetTab)
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        try {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        } catch {
          // Ignore scrollTo errors in jsdom or restricted environments
        }
      }
    },
    [],
  )

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-zinc-900 text-base leading-relaxed">
      {/* Crisp Minimal Header: Fingerprint Icon + Forensic Lab, SUT + Forensic Paper Hub */}
      <header className="border-b-4 border-amber-500 bg-zinc-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 ring-1 ring-amber-400/45">
              <Fingerprint
                data-testid="brand-fingerprint-icon"
                className="h-6 w-6 sm:h-7 sm:w-7 text-amber-400"
                strokeWidth={2}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p
                data-testid="lab-eyebrow"
                className="text-sm sm:text-[15px] font-semibold tracking-wide text-amber-400"
              >
                Forensic Lab, SUT
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight break-words">
                Forensic Paper Hub
              </h1>
            </div>
          </div>

          {/* Primary 3-Tab Navigation (>= 46px height, crisp mobile-friendly labels) */}
          <nav
            aria-label="ประเภทฐานข้อมูล"
            className="mt-4 flex flex-wrap gap-2"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              id="tab-daily"
              aria-selected={activeTab === 'daily'}
              onClick={() => {
                setPendingSearch(null)
                setActiveTab('daily')
              }}
              className={`inline-flex min-h-[46px] flex-auto sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>แนะนำวันนี้</span>
            </button>

            <button
              type="button"
              role="tab"
              id="tab-international"
              aria-selected={activeTab === 'international'}
              onClick={() => {
                setPendingSearch(null)
                setActiveTab('international')
              }}
              className={`inline-flex min-h-[46px] flex-auto sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                activeTab === 'international'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>เปเปอร์ต่างประเทศ</span>
            </button>

            <button
              type="button"
              role="tab"
              id="tab-thai"
              aria-selected={activeTab === 'thai'}
              onClick={() => {
                setPendingSearch(null)
                setActiveTab('thai')
              }}
              className={`inline-flex min-h-[46px] flex-auto sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                activeTab === 'thai'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>เปเปอร์ไทย / วิทยานิพนธ์</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Mobile Frozen-Tab Update Banner */}
      {updateAvailable && (
        <div
          data-testid="update-available-banner"
          role="status"
          className="border-b border-amber-400 bg-amber-100 text-zinc-950"
        >
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
            <p className="text-sm sm:text-[15px] font-semibold text-zinc-950">
              พบเวอร์ชันใหม่
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm sm:text-[15px] font-semibold text-amber-300 shadow-xs transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-1 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              รีเฟรช
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-10 sm:px-6 sm:py-6 lg:px-8">
        {activeTab === 'daily' ? (
          <DailyPicksTab
            scimagoDataset={scimagoDataset}
            scimagoIndex={scimagoIndex}
            tciIndex={tciIndex}
            onExploreKeyword={handleExploreKeyword}
          />
        ) : activeTab === 'international' ? (
          <InternationalTab
            key={
              pendingSearch?.tab === 'international'
                ? `en-${pendingSearch.token}`
                : 'en-idle'
            }
            scimagoDataset={scimagoDataset}
            scimagoIndex={scimagoIndex}
            tciIndex={tciIndex}
            initialSearchQuery={
              pendingSearch?.tab === 'international' ? pendingSearch.query : undefined
            }
          />
        ) : (
          <ThaiTab
            key={pendingSearch?.tab === 'thai' ? `th-${pendingSearch.token}` : 'th-idle'}
            scimagoIndex={scimagoIndex}
            tciIndex={tciIndex}
            initialSearchQuery={
              pendingSearch?.tab === 'thai' ? pendingSearch.query : undefined
            }
          />
        )}
      </main>
    </div>
  )
}

export default App
