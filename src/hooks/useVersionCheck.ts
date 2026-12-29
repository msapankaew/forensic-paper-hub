import { useEffect, useRef, useState } from 'react'
import { APP_BUILD_ID, checkForAppUpdate } from '../utils/version'

export const VERSION_CHECK_THROTTLE_MS = 60_000

/**
 * Detects newly deployed builds when a mobile or desktop tab becomes visible
 * again after being frozen/backgrounded. Throttled to at most once every 60s
 * and disabled when running with buildId === 'dev'.
 */
export function useVersionCheck(currentBuildId: string = APP_BUILD_ID): boolean {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const lastCheckRef = useRef<number>(0)

  useEffect(() => {
    if (!currentBuildId || currentBuildId === 'dev') {
      return
    }

    let cancelled = false

    const maybeCheck = async () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      const now = Date.now()
      if (now - lastCheckRef.current < VERSION_CHECK_THROTTLE_MS) {
        return
      }
      lastCheckRef.current = now

      const result = await checkForAppUpdate(currentBuildId, fetch, now)
      if (!cancelled && result.hasUpdate) {
        setUpdateAvailable(true)
      }
    }

    const handleVisibilityChange = () => {
      void maybeCheck()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [currentBuildId])

  return updateAvailable
}
