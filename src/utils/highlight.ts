export interface HighlightSegment {
  text: string
  highlighted: boolean
}

const BOOLEAN_OPERATORS = new Set(['and', 'or', 'not'])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Extracts quoted phrases and space-separated tokens (>= 2 chars, ignoring boolean operators AND/OR/NOT)
 * from a free-text search query for safe React <mark> highlighting.
 */
export function extractHighlightTerms(query: string | null | undefined): string[] {
  if (!query || typeof query !== 'string') {
    return []
  }

  const normalized = query.replace(/[\u201C\u201D\u201E\u201F]/g, '"').trim()
  if (!normalized) {
    return []
  }

  const rawTokens: string[] = []
  const tokenPattern = /"([^"]+)"|([^\s"]+)/g
  let match: RegExpExecArray | null = tokenPattern.exec(normalized)

  while (match !== null) {
    const candidate = (match[1] ?? match[2] ?? '').trim()
    if (candidate.length >= 2 && !BOOLEAN_OPERATORS.has(candidate.toLowerCase())) {
      rawTokens.push(candidate)
    }
    match = tokenPattern.exec(normalized)
  }

  const seen = new Set<string>()
  const unique: string[] = []
  for (const token of rawTokens) {
    const key = token.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      unique.push(token)
    }
  }

  return unique.sort((a, b) => b.length - a.length)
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
