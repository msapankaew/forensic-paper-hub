import { APP_BUILD_ID } from '../utils/version'

export const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes
export const CACHE_KEY_ROOT = 'fph_oa_cache_'

export function getCachePrefix(buildId: string = APP_BUILD_ID): string {
  return `${CACHE_KEY_ROOT}${buildId}:`
}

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

/**
 * Removes legacy and older-build sessionStorage entries so newly deployed
 * sorting, query, or journal ranking updates take effect immediately.
 */
export function pruneStaleBuildCaches(currentBuildId: string = APP_BUILD_ID): number {
  const storage = getStorage()
  if (!storage) {
    return 0
  }
  const activePrefix = getCachePrefix(currentBuildId)
  let removed = 0
  try {
    const staleKeys: string[] = []
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (key && key.startsWith(CACHE_KEY_ROOT) && !key.startsWith(activePrefix)) {
        staleKeys.push(key)
      }
    }
    for (const key of staleKeys) {
      storage.removeItem(key)
      removed += 1
    }
  } catch {
    // Ignore storage errors in restricted browsers
  }
  return removed
}

export function getCachedValue<T>(
  key: string,
  now: number = Date.now(),
  buildId: string = APP_BUILD_ID,
): T | null {
  const storage = getStorage()
  if (!storage) {
    return null
  }
  const fullKey = `${getCachePrefix(buildId)}${key}`
  try {
    const raw = storage.getItem(fullKey)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as CacheEnvelope<T>
    if (!parsed || typeof parsed.expiresAt !== 'number') {
      storage.removeItem(fullKey)
      return null
    }
    if (now >= parsed.expiresAt) {
      storage.removeItem(fullKey)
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
  buildId: string = APP_BUILD_ID,
): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  const fullKey = `${getCachePrefix(buildId)}${key}`
  const envelope: CacheEnvelope<T> = {
    expiresAt: now + ttlMs,
    data,
  }
  try {
    storage.setItem(fullKey, JSON.stringify(envelope))
  } catch {
    try {
      clearSessionCache()
      storage.setItem(fullKey, JSON.stringify(envelope))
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
      if (key && key.startsWith(CACHE_KEY_ROOT)) {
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
