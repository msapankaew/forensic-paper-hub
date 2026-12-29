import { BookMarked, Dna, Globe2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { InternationalTab } from './components/InternationalTab'
import { ThaiTab } from './components/ThaiTab'
import { loadJournalDatasets } from './services/openalex'
import type { ScimagoDataset, TciDataset } from './types/paper'
import { buildScimagoIndex, buildTciIndex } from './utils/issn'

type ActiveTab = 'international' | 'thai'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('international')
  const [scimagoDataset, setScimagoDataset] = useState<ScimagoDataset | null>(null)
  const [tciDataset, setTciDataset] = useState<TciDataset | null>(null)

  useEffect(() => {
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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-[#0F2942] text-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 ring-1 ring-teal-400/30">
              <Dna className="h-6 w-6 text-teal-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-tight break-words">
                Forensic DNA &amp; Shedder Paper Hub
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                ศูนย์ช่วยสืบค้นบทความวิชาการและวิทยานิพนธ์ด้านนิติพันธุศาสตร์ Touch DNA และ Shedder Status สำหรับนักศึกษา
              </p>
            </div>
          </div>

          {/* Primary 2-Tab Navigation */}
          <nav
            aria-label="ประเภทฐานข้อมูล"
            className="mt-5 flex flex-wrap gap-2"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              id="tab-international"
              aria-selected={activeTab === 'international'}
              onClick={() => setActiveTab('international')}
              className={`inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'international'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'bg-white/10 text-slate-100 hover:bg-white/15'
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
              className={`inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'thai'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'bg-white/10 text-slate-100 hover:bg-white/15'
              }`}
            >
              <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>เปเปอร์ไทย &amp; วิทยานิพนธ์</span>
            </button>
          </nav>
        </div>
      </header>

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
      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 text-xs text-slate-500 space-y-1.5">
          <p className="leading-relaxed">
            Forensic DNA &amp; Shedder Paper Hub เป็นเครื่องมือช่วยสืบค้นข้อมูลวิชาการแบบเป็นกลางผ่านฐานข้อมูลเปิดสาธารณะ (OpenAlex, ThaiJO, ThaiLIS, Google Scholar) โดยไม่มีการจัดเก็บไฟล์ PDF หรือดึงข้อมูลจากเว็บสำนักพิมพ์
          </p>
          <p className="text-slate-400">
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
