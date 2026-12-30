export interface RecentSearchEntry {
  id: string
  query: string
  timestamp: number
}

export const RECENT_STORAGE_PREFIX = 'fph_recent_searches_v3:'
const LEGACY_RECENT_STORAGE_PREFIXES = [
  'fph_recent_searches_v2:',
  'fph_recent_searches_v1:',
] as const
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

/**
 * Strictly sanitizes an unknown parsed payload into deduplicated, non-empty free-text query strings.
 * Automatically discards any legacy non-string objects (e.g., `{ tags: [...], operator: 'AND' }`),
 * nulls, numbers, or blank strings so storage reads/writes can never throw a TypeError.
 */
function sanitizeRecentQueryStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return []
  }

  const seen = new Set<string>()
  const clean: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue
    }
    const normalized = item.trim().replace(/\s+/g, ' ')
    if (normalized.length === 0) {
      continue
    }
    const key = normalized.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    clean.push(normalized)
    if (clean.length >= MAX_RECENT_SEARCHES) {
      break
    }
  }
  return clean
}

function toRecentEntries(queries: string[], timestamp: number = 0): RecentSearchEntry[] {
  return queries.map((query, idx) => ({
    id: query.toLowerCase(),
    query,
    timestamp: timestamp > 0 ? timestamp - idx : 0,
  }))
}

function purgeLegacyRecentKeys(storage: Storage, tab: 'en' | 'th'): void {
  for (const prefix of LEGACY_RECENT_STORAGE_PREFIXES) {
    try {
      storage.removeItem(`${prefix}${tab}`)
    } catch {
      // Ignore storage errors
    }
  }
}

export function loadRecentSearches(tab: 'en' | 'th'): RecentSearchEntry[] {
  try {
    const storage = getLocalStorageSafe()
    if (!storage) {
      return []
    }
    const storageKey = `${RECENT_STORAGE_PREFIX}${tab}`
    const raw = storage.getItem(storageKey)
    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)
    const clean = sanitizeRecentQueryStrings(parsed)

    // Self-heal storage if corrupted or legacy non-string entries were discarded
    if (!Array.isArray(parsed) || clean.length !== parsed.length) {
      try {
        if (clean.length > 0) {
          storage.setItem(storageKey, JSON.stringify(clean))
        } else {
          storage.removeItem(storageKey)
        }
      } catch {
        // Ignore storage write errors
      }
    }

    return toRecentEntries(clean)
  } catch {
    // Corrupted JSON or blocked storage: discard safely and never throw
    try {
      const storage = getLocalStorageSafe()
      storage?.removeItem(`${RECENT_STORAGE_PREFIX}${tab}`)
    } catch {
      // Ignore cleanup errors
    }
    return []
  }
}

export function saveRecentSearch(
  tab: 'en' | 'th',
  query: string,
  now: number = Date.now(),
): RecentSearchEntry[] {
  try {
    const existingQueries = loadRecentSearches(tab)
      .map((entry) => entry.query)
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)

    if (typeof query !== 'string') {
      return toRecentEntries(existingQueries, now)
    }

    const cleaned = query.trim().replace(/\s+/g, ' ')
    if (!cleaned) {
      return toRecentEntries(existingQueries, now)
    }

    const nextQueries = sanitizeRecentQueryStrings([cleaned, ...existingQueries])

    const storage = getLocalStorageSafe()
    if (storage) {
      try {
        storage.setItem(`${RECENT_STORAGE_PREFIX}${tab}`, JSON.stringify(nextQueries))
        purgeLegacyRecentKeys(storage, tab)
      } catch {
        // Ignore storage quota/security errors
      }
    }
    return toRecentEntries(nextQueries, now)
  } catch {
    return []
  }
}

export function removeRecentSearch(tab: 'en' | 'th', id: string): RecentSearchEntry[] {
  try {
    const targetKey = typeof id === 'string' ? id.toLowerCase() : ''
    const nextQueries = sanitizeRecentQueryStrings(
      loadRecentSearches(tab)
        .filter((item) => item.id.toLowerCase() !== targetKey)
        .map((item) => item.query),
    )

    const storage = getLocalStorageSafe()
    if (storage) {
      try {
        storage.setItem(`${RECENT_STORAGE_PREFIX}${tab}`, JSON.stringify(nextQueries))
      } catch {
        // Ignore storage errors
      }
    }
    return toRecentEntries(nextQueries)
  } catch {
    return []
  }
}

export function clearRecentSearches(tab: 'en' | 'th'): void {
  try {
    const storage = getLocalStorageSafe()
    if (storage) {
      storage.removeItem(`${RECENT_STORAGE_PREFIX}${tab}`)
      purgeLegacyRecentKeys(storage, tab)
    }
  } catch {
    // Ignore storage errors
  }
}
