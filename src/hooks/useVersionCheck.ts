import { useEffect, useRef, useState } from 'react'
import { APP_BUILD_ID, checkForAppUpdate } from '../utils/version'

export const VERSION_CHECK_THROTTLE_MS = 60_000

export interface VersionListenerOptions {
  currentBuildId?: string
  onUpdateAvailable: () => void
  fetchImpl?: typeof fetch
  nowFn?: () => number
  throttleMs?: number
}

/**
 * Registers throttled update checks on:
 *  - document `visibilitychange` (when `document.visibilityState === 'visible'`)
 *  - window `pageshow` (when `event.persisted === true` — mobile bfcache restore)
 *  - window `focus`
 * Returns an unsubscribe cleanup function.
 */
export function attachVersionCheckListeners(
  options: VersionListenerOptions,
): () => void {
  const currentBuildId = options.currentBuildId ?? APP_BUILD_ID
  if (!currentBuildId || currentBuildId === 'dev') {
    return () => undefined
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const nowFn = options.nowFn ?? Date.now
  const throttleMs = options.throttleMs ?? VERSION_CHECK_THROTTLE_MS

  let cancelled = false
  let lastCheck = 0

  const maybeCheck = async () => {
    if (cancelled) {
      return
    }
    const now = nowFn()
    if (lastCheck > 0 && now - lastCheck < throttleMs) {
      return
    }
    lastCheck = now

    const result = await checkForAppUpdate(currentBuildId, fetchImpl, now)
    if (!cancelled && result.hasUpdate) {
      options.onUpdateAvailable()
    }
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void maybeCheck()
    }
  }

  const handlePageShow = (event: PageTransitionEvent) => {
    if (event.persisted) {
      void maybeCheck()
    }
  }

  const handleFocus = () => {
    void maybeCheck()
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pageshow', handlePageShow)
  window.addEventListener('focus', handleFocus)

  return () => {
    cancelled = true
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('pageshow', handlePageShow)
    window.removeEventListener('focus', handleFocus)
  }
}

/**
 * Detects newly deployed builds when a mobile or desktop tab resumes
 * via visibilitychange, bfcache pageshow (persisted), or window focus.
 * Throttled to at most once every 60s and disabled when buildId === 'dev'.
 */
export function useVersionCheck(currentBuildId: string = APP_BUILD_ID): boolean {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const triggeredRef = useRef(false)

  useEffect(() => {
    return attachVersionCheckListeners({
      currentBuildId,
      onUpdateAvailable: () => {
        if (!triggeredRef.current) {
          triggeredRef.current = true
          setUpdateAvailable(true)
        }
      },
    })
  }, [currentBuildId])

  return updateAvailable
}
