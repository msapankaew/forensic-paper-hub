export const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes
const CACHE_PREFIX = 'fph_oa_cache_v1:'

interface CacheEnvelope<T> {
  expiresAt: number
  data: T
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage
    }
  } catch {
    return null
  }
  return null
}

export function getCachedValue<T>(
  key: string,
  now: number = Date.now(),
): T | null {
  const storage = getStorage()
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(`${CACHE_PREFIX}${key}`)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as CacheEnvelope<T>
    if (!parsed || typeof parsed.expiresAt !== 'number') {
      storage.removeItem(`${CACHE_PREFIX}${key}`)
      return null
    }
    if (now >= parsed.expiresAt) {
      storage.removeItem(`${CACHE_PREFIX}${key}`)
      return null
    }
    return parsed.data
  } catch {
    return null
  }
}

export function setCachedValue<T>(
  key: string,
  data: T,
  ttlMs: number = DEFAULT_CACHE_TTL_MS,
  now: number = Date.now(),
): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  const envelope: CacheEnvelope<T> = {
    expiresAt: now + ttlMs,
    data,
  }
  try {
    storage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(envelope))
  } catch {
    // Gracefully evict expired or older cache keys if sessionStorage quota is exceeded
    try {
      clearSessionCache()
      storage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(envelope))
    } catch {
      // Ignore storage failure in private/restricted browsers
    }
  }
}

export function clearSessionCache(): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  try {
    const keysToRemove: string[] = []
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (key && key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key)
    }
  } catch {
    // Ignore storage errors
  }
}
