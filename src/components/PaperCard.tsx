import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Quote,
  Unlock,
} from 'lucide-react'
import { useState } from 'react'
import type { CitationFormat, PaperItem, Quartile } from '../types/paper'
import { MISSING_ABSTRACT_NOTE } from '../utils/abstract'
import { formatAuthorsShort, formatCitation } from '../utils/citation'
import { copyToClipboard } from '../utils/clipboard'
import { sanitizeExternalUrl } from '../utils/url'

const QUARTILE_STYLES: Record<Quartile, string> = {
  Q1: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Q2: 'border-blue-200 bg-blue-50 text-blue-800',
  Q3: 'border-amber-200 bg-amber-50 text-amber-800',
  Q4: 'border-slate-300 bg-slate-100 text-slate-700',
}

interface PaperCardProps {
  paper: PaperItem
}

export function PaperCard({ paper }: PaperCardProps) {
  const [abstractOpen, setAbstractOpen] = useState(false)
  const [citationOpen, setCitationOpen] = useState(false)
  const [citationFormat, setCitationFormat] = useState<CitationFormat>('apa')
  const [copiedFormat, setCopiedFormat] = useState<CitationFormat | null>(null)

  const safeExternalUrl = sanitizeExternalUrl(paper.resolvedUrl)
  const quartile = paper.scimagoMatch?.quartile ?? null
  const tciTier = paper.tciMatch?.tier ?? null
  const citationText = formatCitation(paper, citationFormat)

  const triggerCopy = async (format: CitationFormat) => {
    setCitationFormat(format)
    const text = formatCitation(paper, format)
    await copyToClipboard(text)
    setCopiedFormat(format)
    window.setTimeout(() => {
      setCopiedFormat((prev) => (prev === format ? null : prev))
    }, 2200)
  }

  const handlePrimaryCitationClick = async () => {
    const nextOpen = !citationOpen
    setCitationOpen(nextOpen)
    if (nextOpen) {
      await triggerCopy(citationFormat)
    }
  }

  return (
    <article
      data-testid="paper-card"
      data-quartile={quartile ?? 'unranked'}
      data-tci={tciTier ?? 'none'}
      className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs transition hover:border-slate-300"
    >
      {/* Top badges row */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
        {quartile && (
          <span
            title={
              paper.scimagoMatch?.categories
                ? `SCImago ${quartile} — ${paper.scimagoMatch.categories}`
                : `SCImago ${quartile}`
            }
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold tracking-wide ${QUARTILE_STYLES[quartile]}`}
          >
            SCImago {quartile}
          </span>
        )}

        {tciTier && (
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
              tciTier === 'TCI กลุ่ม 1'
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-sky-200 bg-sky-50 text-sky-800'
            }`}
          >
            {tciTier}
          </span>
        )}

        {paper.isOpenAccess && (
          <span className="inline-flex items-center gap-1 rounded-md border border-teal-200/90 bg-teal-50/70 px-2 py-0.5 text-xs font-medium text-teal-800">
            <Unlock className="h-3 w-3 shrink-0" aria-hidden="true" />
            Open Access
          </span>
        )}

        {paper.type === 'review' && (
          <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800">
            Review
          </span>
        )}

        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
          อ้างอิง {paper.citedByCount.toLocaleString()} ครั้ง
        </span>
      </div>

      {/* Title */}
      <h3 className="text-base sm:text-[17px] font-semibold leading-snug text-slate-900 break-words">
        {safeExternalUrl ? (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-teal-800 hover:underline focus:outline-none focus:underline"
          >
            {paper.title}
          </a>
        ) : (
          paper.title
        )}
      </h3>

      {/* Authors + Journal + Year */}
      <div className="mt-2 space-y-1 text-xs sm:text-sm text-slate-600">
        <p className="break-words text-slate-700">
          {formatAuthorsShort(paper.authors)}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 break-words">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {paper.journalName}
          </span>
          {paper.publicationYear && (
            <>
              <span aria-hidden="true">•</span>
              <span className="font-medium text-slate-700">
                {paper.publicationYear}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Expandable Abstract */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => setAbstractOpen((prev) => !prev)}
          aria-expanded={abstractOpen}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
        >
          {abstractOpen ? (
            <>
              <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
              ซ่อนบทคัดย่อ
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
              ดูบทคัดย่อ
            </>
          )}
        </button>

        {abstractOpen && (
          <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/90 p-3.5 text-xs sm:text-sm leading-relaxed text-slate-700 break-words">
            {paper.abstractText ? (
              <p>{paper.abstractText}</p>
            ) : (
              <p className="italic text-slate-600">{MISSING_ABSTRACT_NOTE}</p>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
        {safeExternalUrl ? (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-xs transition hover:bg-[#173a5c] focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-1"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            เปิดเปเปอร์ต้นทาง
          </a>
        ) : (
          <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-400">
            ไม่มีลิงก์ต้นทาง
          </span>
        )}

        <button
          type="button"
          onClick={handlePrimaryCitationClick}
          aria-expanded={citationOpen}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-1 cursor-pointer"
        >
          {copiedFormat ? (
            <>
              <Check className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              คัดลอกแล้ว ({copiedFormat === 'apa' ? 'APA 7th' : 'Vancouver'})
            </>
          ) : (
            <>
              <Quote className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
              คัดลอกอ้างอิง
            </>
          )}
        </button>
      </div>

      {/* Inline Citation Drawer (APA 7th & Vancouver) */}
      {citationOpen && (
        <div
          data-testid="citation-panel"
          className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:text-sm"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => triggerCopy('apa')}
                className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  citationFormat === 'apa'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                APA 7th
              </button>
              <button
                type="button"
                onClick={() => triggerCopy('vancouver')}
                className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  citationFormat === 'vancouver'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Vancouver
              </button>
            </div>

            <button
              type="button"
              onClick={() => triggerCopy(citationFormat)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-100 cursor-pointer"
            >
              {copiedFormat === citationFormat ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  คัดลอก
                </>
              )}
            </button>
          </div>

          <p className="rounded border border-slate-200/80 bg-white p-2.5 font-mono text-xs leading-relaxed text-slate-700 break-words [overflow-wrap:anywhere]">
            {citationText}
          </p>
        </div>
      )}
    </article>
  )
}
