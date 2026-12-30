/**
 * Strictly validates external URLs before rendering.
 * Only permits http:// and https:// URLs with a valid hostname.
 * Blocks javascript:, data:, vbscript:, file:, and malformed strings.
 */
export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null
  }

  const trimmed = rawUrl.trim()
  if (!trimmed) {
    return null
  }

  // Reject ASCII control characters that can confuse URL parsers
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) {
      return null
    }
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null
    }
    if (!parsed.hostname) {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

/**
 * Strictly checks whether a validated URL points to an official tci-thaijo.org host.
 */
export function isThaiJoUrl(rawUrl: string | null | undefined): boolean {
  const safe = sanitizeExternalUrl(rawUrl)
  if (!safe) {
    return false
  }
  try {
    const hostname = new URL(safe).hostname.toLowerCase()
    return hostname === 'tci-thaijo.org' || hostname.endsWith('.tci-thaijo.org')
  } catch {
    return false
  }
}

/**
 * Returns true ONLY for local preview/dev hostnames (`localhost` or `127.0.0.1`).
 * Prevents production hostnames (e.g. `*.pages.dev`) from silently falling back
 * to unauthenticated browser-side `https://api.openalex.org/works` calls.
 */
export function isLocalhostHostname(hostname?: string | null): boolean {
  const raw =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
        ? window.location?.hostname
        : null
  if (!raw || typeof raw !== 'string') {
    return false
  }
  const normalized = raw.trim().toLowerCase()
  return normalized === 'localhost' || normalized === '127.0.0.1'
}

/**
 * Resolves a paper's DOI or landing page URL into a safe external URL.
 * Prefers direct tci-thaijo.org article landing pages so ThaiJO papers link straight
 * to ThaiJO even when a DOI is also present; otherwise prefers DOI over generic landing URL.
 */
export function resolvePaperUrl(
  doi?: string | null,
  landingPageUrl?: string | null,
): string | null {
  const safeLanding = sanitizeExternalUrl(landingPageUrl)
  if (safeLanding && isThaiJoUrl(safeLanding)) {
    return safeLanding
  }

  if (doi && typeof doi === 'string') {
    const trimmedDoi = doi.trim()
    if (trimmedDoi) {
      const candidate = /^https?:\/\//i.test(trimmedDoi)
        ? trimmedDoi
        : /^10\.\d{4,9}\/\S+$/i.test(trimmedDoi)
          ? `https://doi.org/${trimmedDoi}`
          : trimmedDoi
      const safeDoi = sanitizeExternalUrl(candidate)
      if (safeDoi) {
        return safeDoi
      }
    }
  }

  return safeLanding
}

export interface ThaiQuickLaunchLinks {
  thaijoSearch: string
  thaijoPortal: string
  thailisSearch: string
  thailisPortal: string
  googleScholarTh: string
}

export function buildThaiQuickLaunchUrls(keyword: string): ThaiQuickLaunchLinks {
  const cleaned = keyword.trim().replace(/\s+/g, ' ')
  const encodedQuery = encodeURIComponent(cleaned)
  const thailisQ = encodeURIComponent(`site:tdc.thailis.or.th ${cleaned}`.trim())

  return {
    thaijoSearch: cleaned
      ? (sanitizeExternalUrl(`https://www.tci-thaijo.org/articles?q=${encodedQuery}`) ??
        'https://www.tci-thaijo.org/')
      : 'https://www.tci-thaijo.org/',
    thaijoPortal: 'https://www.tci-thaijo.org/',
    thailisSearch:
      sanitizeExternalUrl(`https://www.google.com/search?q=${thailisQ}`) ??
      'https://tdc.thailis.or.th/tdc/basic.php',
    thailisPortal: 'https://tdc.thailis.or.th/tdc/basic.php',
    googleScholarTh:
      sanitizeExternalUrl(`https://scholar.google.com/scholar?hl=th&q=${encodedQuery}`) ??
      'https://scholar.google.com/?hl=th',
  }
}
