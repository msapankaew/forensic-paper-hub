export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim().length > 0
    ? __APP_BUILD_ID__.trim()
    : 'dev'

export interface VersionCheckResult {
  hasUpdate: boolean
  latestBuildId: string | null
}

/**
 * Fetches /version.json (cache: 'no-store') and compares its buildId against
 * the running buildId. Skips checking when running in 'dev' mode and silently
 * ignores network / HTTP / JSON errors so browsing is never disrupted.
 */
export async function checkForAppUpdate(
  currentBuildId: string = APP_BUILD_ID,
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<VersionCheckResult> {
  if (!currentBuildId || currentBuildId === 'dev') {
    return { hasUpdate: false, latestBuildId: null }
  }

  try {
    const response = await fetchImpl(`/version.json?t=${now}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) {
      return { hasUpdate: false, latestBuildId: null }
    }
    const payload = (await response.json()) as { buildId?: unknown }
    const latest =
      typeof payload?.buildId === 'string' ? payload.buildId.trim() : ''
    if (!latest) {
      return { hasUpdate: false, latestBuildId: null }
    }
    return {
      hasUpdate: latest !== currentBuildId,
      latestBuildId: latest,
    }
  } catch {
    return { hasUpdate: false, latestBuildId: null }
  }
}
