export interface HighlightSegment {
  text: string
  highlighted: boolean
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Splits text into plain and highlighted segments using regex-escaped terms.
 * Safe against special regex characters like (STR), C++, [DNA], etc.
 */
export function splitHighlightSegments(
  text: string,
  terms: string[] | undefined,
): HighlightSegment[] {
  if (!text) {
    return []
  }
  const uniqueTerms = Array.from(
    new Set(
      (terms ?? [])
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length)

  if (uniqueTerms.length === 0) {
    return [{ text, highlighted: false }]
  }

  const pattern = new RegExp(`(${uniqueTerms.map(escapeRegExp).join('|')})`, 'gi')
  const parts = text.split(pattern)
  const lowerSet = new Set(uniqueTerms.map((t) => t.toLowerCase()))

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      highlighted: lowerSet.has(part.toLowerCase()),
    }))
}
