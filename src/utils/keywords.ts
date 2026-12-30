export interface RecentSearchEntry {
  id: string
  query: string
  timestamp: number
}

const RECENT_STORAGE_PREFIX = 'fph_recent_searches_v2:'
const LEGACY_RECENT_STORAGE_PREFIX = 'fph_recent_searches_v1:'
const MAX_RECENT_SEARCHES = 5

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeSmartQuotes(value: string): string {
  return value.replace(/[\u201C\u201D\u201E\u201F]/g, '"')
}

/**
 * Checks whether an exact term or phrase is already present in a free-text query
 * as a standalone quoted phrase `"term"` or whitespace-bounded token sequence.
 */
export function isTermPresentInQuery(query: string, term: string): boolean {
  const cleanTerm = term.trim()
  if (!cleanTerm) {
    return false
  }
  const normalized = normalizeSmartQuotes(query).trim()
  if (!normalized) {
    return false
  }
  const escaped = escapeRegExp(cleanTerm)
  const quotedRe = new RegExp(`(?:^|\\s)"${escaped}"(?=\\s|$)`, 'i')
  if (quotedRe.test(normalized)) {
    return true
  }
  const bareRe = new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, 'i')
  return bareRe.test(normalized)
}

/**
 * Appends a term to a free-text query with a single space if not already present.
 */
export function appendFreeTextTerm(query: string, term: string): string {
  const cleanTerm = term.trim()
  if (!cleanTerm) {
    return query.trim()
  }
  if (isTermPresentInQuery(query, cleanTerm)) {
    return query.trim().replace(/\s+/g, ' ')
  }
  const base = query.trim().replace(/\s+/g, ' ')
  return base ? `${base} ${cleanTerm}` : cleanTerm
}

/**
 * Toggles a starter/bank term inside a free-text query:
 * - If exact term (quoted or bare) is already present, removes it cleanly and collapses whitespace.
 * - Otherwise appends it with a single space.
 */
export function toggleFreeTextTerm(query: string, term: string): string {
  const cleanTerm = term.trim()
  if (!cleanTerm) {
    return query.trim().replace(/\s+/g, ' ')
  }
  const normalized = normalizeSmartQuotes(query).trim()
  if (!normalized) {
    return cleanTerm
  }

  const escaped = escapeRegExp(cleanTerm)
  const quotedRe = new RegExp(`(^|\\s)"${escaped}"(?=\\s|$)`, 'i')
  if (quotedRe.test(normalized)) {
    return normalized
      .replace(quotedRe, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  }

  const bareRe = new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'i')
  if (bareRe.test(normalized)) {
    return normalized
      .replace(bareRe, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  }

  return `${normalized.replace(/\s+/g, ' ')} ${cleanTerm}`
}

export interface TypingFragmentInfo {
  /** The active fragment being typed at the end of the input (without leading quote). */
  fragment: string
  /** Everything before the active fragment. */
  prefix: string
  /** True if the user is currently typing inside an unclosed double quote. */
  inQuote: boolean
}

/**
 * Extracts the active word/fragment currently being typed at the end of a free-text query
 * for offline forensic auto-suggest.
 */
export function extractLastTypingFragment(rawInput: string): TypingFragmentInfo {
  const normalized = normalizeSmartQuotes(rawInput)
  if (!normalized || /\s$/.test(normalized)) {
    return { fragment: '', prefix: normalized, inQuote: false }
  }

  // If the string ends with a closed quote (even number of quotes and trailing `"`), don't suggest
  const quoteCount = (normalized.match(/"/g) ?? []).length
  if (normalized.endsWith('"') && quoteCount % 2 === 0) {
    return { fragment: '', prefix: normalized, inQuote: false }
  }

  // If user is typing inside an unclosed quote, extract everything after the last `"`
  if (quoteCount % 2 === 1) {
    const lastQuoteIdx = normalized.lastIndexOf('"')
    const fragment = normalized.slice(lastQuoteIdx + 1).trim()
    const prefix = normalized.slice(0, lastQuoteIdx)
    return { fragment, prefix, inQuote: true }
  }

  const lastSpaceIdx = normalized.lastIndexOf(' ')
  if (lastSpaceIdx === -1) {
    return { fragment: normalized.trim(), prefix: '', inQuote: false }
  }

  return {
    fragment: normalized.slice(lastSpaceIdx + 1).trim(),
    prefix: normalized.slice(0, lastSpaceIdx + 1),
    inQuote: false,
  }
}

/**
 * Replaces the currently typed trailing fragment (or multi-word prefix match) with the chosen suggestion.
 */
export function applySuggestionToQuery(rawInput: string, suggestion: string): string {
  const cleanSuggestion = suggestion.trim()
  if (!cleanSuggestion) {
    return rawInput.trim()
  }

  const normalized = normalizeSmartQuotes(rawInput)
  const { fragment, prefix, inQuote } = extractLastTypingFragment(normalized)

  if (!fragment) {
    return appendFreeTextTerm(normalized, cleanSuggestion)
  }

  if (inQuote) {
    const cleanPrefix = prefix.trimEnd()
    return cleanPrefix ? `${cleanPrefix} "${cleanSuggestion}"` : `"${cleanSuggestion}"`
  }

  // Check if the previous word + current fragment forms a prefix of the suggestion (e.g., "touch d" -> "touch DNA")
  const trimmedPrefix = prefix.trimEnd()
  if (trimmedPrefix) {
    const prevSpaceIdx = trimmedPrefix.lastIndexOf(' ')
    const prevWord = prevSpaceIdx === -1 ? trimmedPrefix : trimmedPrefix.slice(prevSpaceIdx + 1)
    const combinedTail = `${prevWord} ${fragment}`.toLowerCase()
    if (cleanSuggestion.toLowerCase().startsWith(combinedTail)) {
      const beforePrevWord = prevSpaceIdx === -1 ? '' : trimmedPrefix.slice(0, prevSpaceIdx).trimEnd()
      return beforePrevWord ? `${beforePrevWord} ${cleanSuggestion}` : cleanSuggestion
    }
  }

  const cleanPrefix = prefix.trimEnd()
  return cleanPrefix ? `${cleanPrefix} ${cleanSuggestion}` : cleanSuggestion
}

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    return null
  }
  return null
}

function convertLegacyEntries(raw: string): RecentSearchEntry[] {
  try {
    const parsed = JSON.parse(raw) as Array<{
      id?: string
      tags?: Array<{ text?: string; exclude?: boolean }>
      operator?: string
      timestamp?: number
    }>
    if (!Array.isArray(parsed)) {
      return []
    }
    const converted: RecentSearchEntry[] = []
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || !Array.isArray(item.tags)) {
        continue
      }
      const positives = item.tags
        .filter((t) => t && !t.exclude && typeof t.text === 'string' && t.text.trim())
        .map((t) => t.text!.trim())
      if (positives.length === 0) {
        continue
      }
      const query = positives.join(' ')
      converted.push({
        id: item.id,
        query,
        timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
      })
    }
    return converted.slice(0, MAX_RECENT_SEARCHES)
  } catch {
    return []
  }
}

export function loadRecentSearches(tab: 'en' | 'th'): RecentSearchEntry[] {
  const storage = getLocalStorageSafe()
  if (!storage) {
    return []
  }
  try {
    const raw = storage.getItem(`${RECENT_STORAGE_PREFIX}${tab}`)
    if (raw) {
      const parsed = JSON.parse(raw) as RecentSearchEntry[]
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item) =>
              item &&
              typeof item.id === 'string' &&
              typeof item.query === 'string' &&
              item.query.trim().length > 0,
          )
          .slice(0, MAX_RECENT_SEARCHES)
      }
    }

    // One-time graceful read from legacy v1 storage if present
    const legacyRaw = storage.getItem(`${LEGACY_RECENT_STORAGE_PREFIX}${tab}`)
    if (legacyRaw) {
      return convertLegacyEntries(legacyRaw)
    }
    return []
  } catch {
    return []
  }
}

export function saveRecentSearch(
  tab: 'en' | 'th',
  query: string,
  now: number = Date.now(),
): RecentSearchEntry[] {
  const cleaned = query.trim().replace(/\s+/g, ' ')
  if (!cleaned) {
    return loadRecentSearches(tab)
  }

  const existing = loadRecentSearches(tab)
  const key = cleaned.toLowerCase()
  const deduped = existing.filter((entry) => entry.query.trim().toLowerCase() !== key)
  const next: RecentSearchEntry[] = [
    {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      query: cleaned,
      timestamp: now,
    },
    ...deduped,
  ].slice(0, MAX_RECENT_SEARCHES)

  const storage = getLocalStorageSafe()
  if (storage) {
    try {
      storage.setItem(`${RECENT_STORAGE_PREFIX}${tab}`, JSON.stringify(next))
    } catch {
      // Ignore storage errors
    }
  }
  return next
}

export function removeRecentSearch(tab: 'en' | 'th', id: string): RecentSearchEntry[] {
  const next = loadRecentSearches(tab).filter((item) => item.id !== id)
  const storage = getLocalStorageSafe()
  if (storage) {
    try {
      storage.setItem(`${RECENT_STORAGE_PREFIX}${tab}`, JSON.stringify(next))
    } catch {
      // Ignore storage errors
    }
  }
  return next
}

export function clearRecentSearches(tab: 'en' | 'th'): void {
  const storage = getLocalStorageSafe()
  if (storage) {
    try {
      storage.removeItem(`${RECENT_STORAGE_PREFIX}${tab}`)
      storage.removeItem(`${LEGACY_RECENT_STORAGE_PREFIX}${tab}`)
    } catch {
      // Ignore storage errors
    }
  }
}
