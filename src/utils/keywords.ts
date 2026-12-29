export type SearchOperator = 'AND' | 'OR'

export interface KeywordTag {
  text: string
  exclude: boolean
}

export interface RecentSearchEntry {
  id: string
  tags: KeywordTag[]
  operator: SearchOperator
  timestamp: number
}

const RECENT_STORAGE_PREFIX = 'fph_recent_searches_v1:'
const MAX_RECENT_SEARCHES = 5

/**
 * Parses a raw user token into a normalized KeywordTag.
 * Leading `-` marks an exclude term (e.g., `-plant` -> { text: 'plant', exclude: true }).
 */
export function parseRawKeywordToken(raw: string): KeywordTag | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  const exclude = trimmed.startsWith('-')
  const withoutDash = (exclude ? trimmed.slice(1) : trimmed).trim()
  const cleaned = withoutDash.replace(/^["']+|["']+$/g, '').trim()
  if (!cleaned) {
    return null
  }
  return { text: cleaned, exclude }
}

/**
 * Appends a tag if not already present (case-insensitive on text + exclude).
 * If the exact text exists with the opposite exclude flag, updates it cleanly.
 */
export function addTagUnique(tags: KeywordTag[], candidate: KeywordTag): KeywordTag[] {
  const targetLower = candidate.text.toLowerCase()
  const existingIdx = tags.findIndex((t) => t.text.toLowerCase() === targetLower)
  if (existingIdx >= 0) {
    if (tags[existingIdx].exclude === candidate.exclude) {
      return tags
    }
    const next = [...tags]
    next[existingIdx] = candidate
    return next
  }
  return [...tags, candidate]
}

/**
 * Toggles a positive keyword chip: appends if not present, removes if already present.
 */
export function togglePositiveTag(tags: KeywordTag[], term: string): KeywordTag[] {
  const parsed = parseRawKeywordToken(term)
  if (!parsed) {
    return tags
  }
  const targetLower = parsed.text.toLowerCase()
  const exists = tags.some(
    (t) => !t.exclude && t.text.toLowerCase() === targetLower,
  )
  if (exists) {
    return tags.filter((t) => t.text.toLowerCase() !== targetLower || t.exclude)
  }
  return addTagUnique(tags, { text: parsed.text, exclude: false })
}

/**
 * Merges committed tags with any un-committed text currently typed in the input
 * (supporting comma-separated terms when pressing Search directly without Enter).
 */
export function mergeTagsWithPendingInput(
  tags: KeywordTag[],
  pendingInput: string,
): KeywordTag[] {
  const trimmed = pendingInput.trim()
  if (!trimmed) {
    return tags
  }
  const parts = trimmed.split(',')
  let merged = [...tags]
  for (const part of parts) {
    const parsed = parseRawKeywordToken(part)
    if (parsed) {
      merged = addTagUnique(merged, parsed)
    }
  }
  return merged
}

export function splitPositiveAndExclude(tags: KeywordTag[]): {
  positive: string[]
  exclude: string[]
} {
  const positive: string[] = []
  const exclude: string[] = []
  for (const tag of tags) {
    if (tag.exclude) {
      exclude.push(tag.text)
    } else {
      positive.push(tag.text)
    }
  }
  return { positive, exclude }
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

function buildRecentSignature(tags: KeywordTag[], operator: SearchOperator): string {
  const normalized = tags
    .map((t) => `${t.exclude ? '-' : '+'}${t.text.toLowerCase()}`)
    .join('|')
  return `${operator}:${normalized}`
}

export function loadRecentSearches(tab: 'en' | 'th'): RecentSearchEntry[] {
  const storage = getLocalStorageSafe()
  if (!storage) {
    return []
  }
  try {
    const raw = storage.getItem(`${RECENT_STORAGE_PREFIX}${tab}`)
    if (!raw) {
      return []
    }
    const parsed = JSON.parse(raw) as RecentSearchEntry[]
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          Array.isArray(item.tags) &&
          item.tags.length > 0 &&
          (item.operator === 'AND' || item.operator === 'OR'),
      )
      .slice(0, MAX_RECENT_SEARCHES)
  } catch {
    return []
  }
}

export function saveRecentSearch(
  tab: 'en' | 'th',
  tags: KeywordTag[],
  operator: SearchOperator,
  now: number = Date.now(),
): RecentSearchEntry[] {
  const { positive } = splitPositiveAndExclude(tags)
  if (positive.length === 0) {
    return loadRecentSearches(tab)
  }
  const existing = loadRecentSearches(tab)
  const sig = buildRecentSignature(tags, operator)
  const deduped = existing.filter(
    (entry) => buildRecentSignature(entry.tags, entry.operator) !== sig,
  )
  const next: RecentSearchEntry[] = [
    { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, tags, operator, timestamp: now },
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
    } catch {
      // Ignore storage errors
    }
  }
}
