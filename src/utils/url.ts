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
 * Resolves a paper's DOI or landing page URL into a safe external URL.
 */
export function resolvePaperUrl(
  doi?: string | null,
  landingPageUrl?: string | null,
): string | null {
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

  return sanitizeExternalUrl(landingPageUrl)
}

export interface ThaiQuickLaunchLinks {
  thaijoSearch: string
  thaijoPortal: string
  thailisSearch: string
  thailisPortal: string
  googleScholarTh: string
}

export function buildThaiQuickLaunchUrls(keyword: string): ThaiQuickLaunchLinks {
  const cleaned = keyword.trim()
  const encodedQuery = encodeURIComponent(cleaned)
  const thaijoQ = encodeURIComponent(`site:tci-thaijo.org ${cleaned}`.trim())
  const thailisQ = encodeURIComponent(`site:tdc.thailis.or.th ${cleaned}`.trim())

  return {
    thaijoSearch:
      sanitizeExternalUrl(`https://www.google.com/search?q=${thaijoQ}`) ??
      'https://www.tci-thaijo.org/',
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
