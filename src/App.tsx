import { BookMarked, Dna, Globe2, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { InternationalTab } from './components/InternationalTab'
import { ThaiTab } from './components/ThaiTab'
import { useVersionCheck } from './hooks/useVersionCheck'
import { pruneStaleBuildCaches } from './services/cache'
import { loadJournalDatasets } from './services/openalex'
import type { ScimagoDataset, TciDataset } from './types/paper'
import { buildScimagoIndex, buildTciIndex } from './utils/issn'

type ActiveTab = 'international' | 'thai'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('international')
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

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-zinc-900 text-base leading-relaxed">
      {/* Forensic Charcoal Header with Subtle Amber Accent Strip */}
      <header className="border-b-4 border-amber-500 bg-zinc-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 ring-1 ring-amber-400/40">
              <Dna className="h-6 w-6 text-amber-400" aria-hidden="true" />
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
              <p className="mt-1 text-sm sm:text-base text-zinc-200 leading-relaxed">
                ศูนย์ช่วยสืบค้นบทความวิจัยและวิทยานิพนธ์ด้านนิติพันธุศาสตร์ Touch DNA และ Shedder Status
              </p>
            </div>
          </div>

          {/* Primary 2-Tab Navigation (>= 46px height, high contrast) */}
          <nav
            aria-label="ประเภทฐานข้อมูล"
            className="mt-5 flex flex-wrap gap-2.5"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              id="tab-international"
              aria-selected={activeTab === 'international'}
              onClick={() => setActiveTab('international')}
              className={`inline-flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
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
              onClick={() => setActiveTab('thai')}
              className={`inline-flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm sm:text-[15px] font-semibold transition cursor-pointer ${
                activeTab === 'thai'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>เปเปอร์ไทย &amp; วิทยานิพนธ์</span>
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
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <p className="text-sm sm:text-[15px] font-semibold text-zinc-950">
              พบอัปเดตเวอร์ชันใหม่ของเว็บ
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm sm:text-[15px] font-semibold text-amber-300 shadow-xs transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-1 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              รีเฟรชเพื่อดูเวอร์ชันล่าสุด
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        {activeTab === 'international' ? (
          <InternationalTab
            scimagoDataset={scimagoDataset}
            scimagoIndex={scimagoIndex}
            tciIndex={tciIndex}
          />
        ) : (
          <ThaiTab scimagoIndex={scimagoIndex} tciIndex={tciIndex} />
        )}
      </main>

      {/* Academic Footer with Dataset Version Info */}
      <footer className="mt-8 border-t border-zinc-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 text-sm text-zinc-600 space-y-1.5 leading-relaxed">
          <p>
            Forensic Paper Hub (Forensic Lab, SUT) เป็นเครื่องมือช่วยสืบค้นข้อมูลวิชาการแบบเป็นกลางผ่านฐานข้อมูลเปิดสาธารณะ (OpenAlex, ThaiJO, ThaiLIS, Google Scholar) โดยไม่มีการจัดเก็บไฟล์ PDF หรือดึงข้อมูลจากเว็บสำนักพิมพ์
          </p>
          <p className="text-zinc-500">
            ชุดข้อมูลการจัดอันดับวารสาร:{' '}
            {scimagoDataset
              ? `${scimagoDataset.source} (อัปเดต ${scimagoDataset.updatedAt}, ${scimagoDataset.journals.length} วารสาร Q1–Q4)`
              : 'กำลังโหลด SCImago Q1–Q4 Dataset'}{' '}
            •{' '}
            {tciDataset
              ? `${tciDataset.source} (อัปเดต ${tciDataset.updatedAt}, ${tciDataset.journals.length} วารสาร)`
              : 'กำลังโหลด TCI Dataset'}
          </p>
        </div>
      </footer>
    </div>
  )
}

export default App
