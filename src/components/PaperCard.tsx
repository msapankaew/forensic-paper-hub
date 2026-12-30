import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Quote,
  Search,
  Unlock,
} from 'lucide-react'
import { useState } from 'react'
import type { CitationFormat, PaperItem, Quartile } from '../types/paper'
import { MISSING_ABSTRACT_NOTE } from '../utils/abstract'
import { formatAuthorsShort, formatCitation } from '../utils/citation'
import { copyToClipboard } from '../utils/clipboard'
import { isThaiJoUrl, sanitizeExternalUrl } from '../utils/url'
import { HighlightText } from './HighlightText'

const QUARTILE_STYLES: Record<Quartile, string> = {
  Q1: 'border-amber-500/40 bg-zinc-900 text-amber-300',
  Q2: 'border-amber-300 bg-amber-100 text-amber-950',
  Q3: 'border-stone-300 bg-stone-200 text-stone-900',
  Q4: 'border-slate-300 bg-slate-100 text-slate-700',
}

export interface DailyHighlightMeta {
  matchedKeyword: string
  highlightReason: string
  onKeywordClick?: (keyword: string) => void
}

interface PaperCardProps {
  paper: PaperItem
  highlightTerms?: string[]
  dailyHighlight?: DailyHighlightMeta
}

export function PaperCard({ paper, highlightTerms, dailyHighlight }: PaperCardProps) {
  const [abstractOpen, setAbstractOpen] = useState(false)
  const [citationOpen, setCitationOpen] = useState(false)
  const [citationFormat, setCitationFormat] = useState<CitationFormat>('apa')
  const [copiedFormat, setCopiedFormat] = useState<CitationFormat | null>(null)

  const safeExternalUrl = sanitizeExternalUrl(paper.resolvedUrl)
  const isThaiJoArticle = isThaiJoUrl(safeExternalUrl)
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
      className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 shadow-xs transition hover:border-zinc-300"
    >
      {/* Optional Daily Curated Highlight Strip */}
      {dailyHighlight && (
        <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-zinc-100 pb-2.5">
          {dailyHighlight.onKeywordClick ? (
            <button
              type="button"
              data-testid="daily-pick-keyword-chip"
              onClick={() =>
                dailyHighlight.onKeywordClick?.(dailyHighlight.matchedKeyword)
              }
              title={`ค้นหาเพิ่มเติมด้วยคำว่า "${dailyHighlight.matchedKeyword}"`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="break-words">{dailyHighlight.matchedKeyword}</span>
            </button>
          ) : (
            <span
              data-testid="daily-pick-keyword-chip"
              className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-sm font-semibold text-zinc-900"
            >
              {dailyHighlight.matchedKeyword}
            </span>
          )}

          <span
            data-testid="daily-pick-reason"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 py-1 text-sm font-medium text-zinc-700 break-words"
          >
            {dailyHighlight.highlightReason}
          </span>
        </div>
      )}

      {/* Top badges row */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        {quartile && (
          <span
            aria-label={`SCImago ${quartile}`}
            title={
              paper.scimagoMatch?.categories
                ? `SCImago ${quartile} — ${paper.scimagoMatch.categories}`
                : `SCImago ${quartile}`
            }
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-semibold tracking-wide ${QUARTILE_STYLES[quartile]}`}
          >
            {quartile}
          </span>
        )}

        {tciTier && (
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-semibold ${
              tciTier === 'TCI กลุ่ม 1'
                ? 'border-amber-400 bg-amber-100 text-zinc-900'
                : 'border-stone-400 bg-stone-200 text-stone-900'
            }`}
          >
            {tciTier}
          </span>
        )}

        {paper.isOpenAccess && (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-sm font-medium text-amber-950">
            <Unlock className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            OA
          </span>
        )}

        {paper.type === 'review' && (
          <span className="inline-flex items-center rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-sm font-medium text-zinc-800">
            Review
          </span>
        )}

        <span className="inline-flex items-center rounded-md border border-zinc-200 bg-stone-50 px-2 py-0.5 text-sm font-medium text-zinc-700">
          อ้างอิง {paper.citedByCount.toLocaleString()}
        </span>
      </div>

      {/* Title (>= 18px) */}
      <h3
        data-testid="paper-card-title"
        className="text-lg sm:text-[19px] font-semibold leading-snug text-zinc-900 break-words"
      >
        {safeExternalUrl ? (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-amber-800 hover:underline focus:outline-none focus:underline"
          >
            <HighlightText text={paper.title} terms={highlightTerms} />
          </a>
        ) : (
          <HighlightText text={paper.title} terms={highlightTerms} />
        )}
      </h3>

      {/* Authors + Journal + Year */}
      <div className="mt-2 space-y-1 text-sm sm:text-[15px] text-zinc-700 leading-relaxed">
        <p className="break-words text-zinc-800">
          {formatAuthorsShort(paper.authors)}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-zinc-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 break-words">
            <BookOpen className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            {paper.journalName}
          </span>
          {paper.publicationYear && (
            <>
              <span aria-hidden="true">•</span>
              <span className="font-semibold text-zinc-900">
                {paper.publicationYear}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Expandable Abstract */}
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => setAbstractOpen((prev) => !prev)}
          aria-expanded={abstractOpen}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm sm:text-[15px] font-medium text-zinc-800 transition hover:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
        >
          {abstractOpen ? (
            <>
              <ChevronUp className="h-4 w-4 text-zinc-600" aria-hidden="true" />
              ซ่อนบทคัดย่อ
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 text-zinc-600" aria-hidden="true" />
              บทคัดย่อ
            </>
          )}
        </button>

        {abstractOpen && (
          <div className="mt-2 rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 text-[15px] sm:text-base leading-relaxed text-zinc-800 break-words">
            {paper.abstractText ? (
              <p>
                <HighlightText text={paper.abstractText} terms={highlightTerms} />
              </p>
            ) : (
              <p className="italic text-zinc-600">{MISSING_ABSTRACT_NOTE}</p>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons (>= 44px touch targets) */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
        {safeExternalUrl ? (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="paper-primary-link"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm sm:text-[15px] font-semibold text-white shadow-xs transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1"
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            {isThaiJoArticle
              ? 'เปิดบทความ ThaiJO'
              : paper.doi
                ? 'เปิด DOI'
                : 'เปิดเปเปอร์'}
          </a>
        ) : (
          <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-200 bg-stone-100 px-4 py-2 text-sm sm:text-[15px] font-medium text-zinc-500">
            ไม่มีลิงก์
          </span>
        )}

        <button
          type="button"
          onClick={handlePrimaryCitationClick}
          aria-expanded={citationOpen}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm sm:text-[15px] font-semibold text-zinc-900 transition hover:bg-amber-50 hover:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 cursor-pointer"
        >
          {copiedFormat ? (
            <>
              <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              คัดลอกแล้ว ({copiedFormat === 'apa' ? 'APA 7th' : 'Vancouver'})
            </>
          ) : (
            <>
              <Quote className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              คัดลอกอ้างอิง
            </>
          )}
        </button>
      </div>

      {/* Inline Citation Drawer (APA 7th & Vancouver) */}
      {citationOpen && (
        <div
          data-testid="citation-panel"
          className="mt-3 rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 text-sm"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1">
              <button
                type="button"
                onClick={() => triggerCopy('apa')}
                className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                  citationFormat === 'apa'
                    ? 'bg-zinc-900 text-amber-300'
                    : 'text-zinc-700 hover:bg-stone-100'
                }`}
              >
                APA 7th
              </button>
              <button
                type="button"
                onClick={() => triggerCopy('vancouver')}
                className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                  citationFormat === 'vancouver'
                    ? 'bg-zinc-900 text-amber-300'
                    : 'text-zinc-700 hover:bg-stone-100'
                }`}
              >
                Vancouver
              </button>
            </div>

            <button
              type="button"
              onClick={() => triggerCopy(citationFormat)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3.5 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-amber-200 cursor-pointer"
            >
              {copiedFormat === citationFormat ? (
                <>
                  <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  คัดลอก
                </>
              )}
            </button>
          </div>

          <p className="rounded-lg border border-zinc-200 bg-white p-3 font-mono text-sm leading-relaxed text-zinc-800 break-words [overflow-wrap:anywhere]">
            {citationText}
          </p>
        </div>
      )}
    </article>
  )
}
