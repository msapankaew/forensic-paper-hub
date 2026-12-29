import type {
  PaperItem,
  Quartile,
  ScimagoDataset,
  ScimagoJournal,
  TciDataset,
  TciFilterOption,
  TciJournal,
} from '../types/paper'

const ISSN_REGEX = /^[0-9]{7}[0-9X]$/

/**
 * Normalizes an ISSN by removing hyphens/spaces and uppercasing.
 * Returns null if the resulting value is not a valid 8-character ISSN.
 */
export function normalizeIssn(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') {
    return null
  }
  const cleaned = raw.replace(/[\s-]/g, '').toUpperCase()
  return ISSN_REGEX.test(cleaned) ? cleaned : null
}

/**
 * Formats an 8-character normalized ISSN into hyphenated XXXX-XXXX form for OpenAlex filters.
 */
export function formatIssnHyphenated(raw: string): string | null {
  const norm = normalizeIssn(raw)
  if (!norm) {
    return null
  }
  return `${norm.slice(0, 4)}-${norm.slice(4)}`
}

export function buildScimagoIndex(dataset: ScimagoDataset | null): Map<string, ScimagoJournal> {
  const map = new Map<string, ScimagoJournal>()
  if (!dataset) {
    return map
  }
  for (const journal of dataset.journals) {
    for (const issn of journal.issns) {
      const norm = normalizeIssn(issn)
      if (norm && !map.has(norm)) {
        map.set(norm, journal)
      }
    }
  }
  return map
}

export function buildTciIndex(dataset: TciDataset | null): Map<string, TciJournal> {
  const map = new Map<string, TciJournal>()
  if (!dataset) {
    return map
  }
  for (const journal of dataset.journals) {
    for (const issn of journal.issns) {
      const norm = normalizeIssn(issn)
      if (norm && !map.has(norm)) {
        map.set(norm, journal)
      }
    }
  }
  return map
}

function collectNormalizedIssns(
  issns?: string[] | null,
  issnL?: string | null,
): string[] {
  const collected: string[] = []
  const seen = new Set<string>()

  const pushIfValid = (value?: string | null) => {
    const norm = normalizeIssn(value)
    if (norm && !seen.has(norm)) {
      seen.add(norm)
      collected.push(norm)
    }
  }

  pushIfValid(issnL)
  if (Array.isArray(issns)) {
    for (const item of issns) {
      pushIfValid(item)
    }
  }

  return collected
}

export function matchScimagoJournal(
  issns: string[] | null | undefined,
  issnL: string | null | undefined,
  index: Map<string, ScimagoJournal>,
): ScimagoJournal | null {
  const candidates = collectNormalizedIssns(issns, issnL)
  for (const code of candidates) {
    const match = index.get(code)
    if (match) {
      return match
    }
  }
  return null
}

export function matchTciJournal(
  issns: string[] | null | undefined,
  issnL: string | null | undefined,
  index: Map<string, TciJournal>,
): TciJournal | null {
  const candidates = collectNormalizedIssns(issns, issnL)
  for (const code of candidates) {
    const match = index.get(code)
    if (match) {
      return match
    }
  }
  return null
}

export function filterPapersByQuartile(
  papers: PaperItem[],
  selectedQuartiles: Set<Quartile>,
  includeUnranked: boolean,
): PaperItem[] {
  return papers.filter((paper) => {
    const q = paper.scimagoMatch?.quartile
    if (!q) {
      return includeUnranked
    }
    return selectedQuartiles.has(q)
  })
}

export function filterPapersByTciTier(
  papers: PaperItem[],
  tciFilter: TciFilterOption,
): PaperItem[] {
  if (tciFilter === 'all') {
    return papers
  }
  return papers.filter((paper) => paper.tciMatch?.tier === tciFilter)
}

export const MAX_FORENSIC_FILTER_ISSNS = 40

/**
 * Collects hyphenated ISSNs from core forensic journals (isCoreForensic: true)
 * matching selected quartiles, capped at maxIssns (default 40) to prevent
 * HTTP 400 / 414 URI Too Long errors when scimago_forensic.json is expanded.
 */
export function collectForensicFilterIssns(
  dataset: ScimagoDataset | null,
  selectedQuartiles: Set<Quartile>,
  maxIssns: number = MAX_FORENSIC_FILTER_ISSNS,
): string[] {
  if (!dataset || maxIssns <= 0) {
    return []
  }
  const seen = new Set<string>()
  const hyphenated: string[] = []
  for (const journal of dataset.journals) {
    if (!journal.isCoreForensic) {
      continue
    }
    if (selectedQuartiles.size > 0 && !selectedQuartiles.has(journal.quartile)) {
      continue
    }
    for (const raw of journal.issns) {
      if (hyphenated.length >= maxIssns) {
        return hyphenated
      }
      const formatted = formatIssnHyphenated(raw)
      if (formatted && !seen.has(formatted)) {
        seen.add(formatted)
        hyphenated.push(formatted)
      }
    }
  }
  return hyphenated
}
