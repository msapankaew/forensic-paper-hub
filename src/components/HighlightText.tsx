import { Fragment } from 'react'
import { splitHighlightSegments } from '../utils/highlight'

interface HighlightTextProps {
  text: string
  terms?: string[]
}

/**
 * Safely highlights matched positive keywords using pure React <mark> elements
 * without raw HTML string injection.
 */
export function HighlightText({ text, terms }: HighlightTextProps) {
  const segments = splitHighlightSegments(text, terms)
  if (segments.length === 0) {
    return null
  }
  return (
    <>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            className="bg-amber-200/80 text-zinc-950 rounded px-0.5"
          >
            {seg.text}
          </mark>
        ) : (
          <Fragment key={idx}>{seg.text}</Fragment>
        ),
      )}
    </>
  )
}
