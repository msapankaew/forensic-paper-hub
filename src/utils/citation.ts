import type { CitationFormat, PaperItem } from '../types/paper'

function splitAuthorName(fullName: string): { surname: string; givenParts: string[] } {
  const trimmed = fullName.trim().replace(/\s+/g, ' ')
  if (!trimmed) {
    return { surname: '', givenParts: [] }
  }
  if (trimmed.includes(',')) {
    const [last, rest] = trimmed.split(',', 2)
    return {
      surname: last.trim(),
      givenParts: (rest || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean),
    }
  }
  const tokens = trimmed.split(' ')
  if (tokens.length === 1) {
    return { surname: tokens[0], givenParts: [] }
  }
  return {
    surname: tokens[tokens.length - 1],
    givenParts: tokens.slice(0, -1),
  }
}

function formatApaAuthor(fullName: string): string {
  const { surname, givenParts } = splitAuthorName(fullName)
  if (!surname) {
    return ''
  }
  if (givenParts.length === 0) {
    return surname
  }
  const initials = givenParts
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ')
  return `${surname}, ${initials}`
}

function formatVancouverAuthor(fullName: string): string {
  const { surname, givenParts } = splitAuthorName(fullName)
  if (!surname) {
    return ''
  }
  if (givenParts.length === 0) {
    return surname
  }
  const initials = givenParts.map((part) => part[0].toUpperCase()).join('')
  return `${surname} ${initials}`
}

/**
 * Formats an author list for card display with clean truncation using "et al.".
 */
export function formatAuthorsShort(authors: string[], maxVisible = 3): string {
  const valid = authors.map((a) => a.trim()).filter(Boolean)
  if (valid.length === 0) {
    return 'Unknown author'
  }
  if (valid.length <= maxVisible) {
    return valid.join(', ')
  }
  return `${valid.slice(0, maxVisible).join(', ')} et al.`
}

/**
 * Formats a citation in APA 7th edition style.
 */
export function formatCitationAPA(paper: PaperItem): string {
  const validAuthors = paper.authors.map(formatApaAuthor).filter(Boolean)
  let authorSegment = 'Unknown Author.'

  if (validAuthors.length === 1) {
    authorSegment = `${validAuthors[0]}`
    if (!authorSegment.endsWith('.')) {
      authorSegment += '.'
    }
  } else if (validAuthors.length === 2) {
    authorSegment = `${validAuthors[0]}, & ${validAuthors[1]}`
  } else if (validAuthors.length > 2 && validAuthors.length <= 20) {
    const allButLast = validAuthors.slice(0, -1).join(', ')
    authorSegment = `${allButLast}, & ${validAuthors[validAuthors.length - 1]}`
  } else if (validAuthors.length > 20) {
    const first19 = validAuthors.slice(0, 19).join(', ')
    authorSegment = `${first19}, ... ${validAuthors[validAuthors.length - 1]}`
  }

  const yearSegment = paper.publicationYear ? `(${paper.publicationYear}).` : '(n.d.).'
  const titleClean = paper.title.trim().replace(/\.$/, '')
  const journalClean = paper.journalName.trim()

  const volume = paper.biblio?.volume?.trim()
  const issue = paper.biblio?.issue?.trim()
  const pages =
    paper.biblio?.firstPage && paper.biblio?.lastPage
      ? `${paper.biblio.firstPage}-${paper.biblio.lastPage}`
      : paper.biblio?.firstPage || ''

  let sourceSegment = journalClean
  if (volume) {
    sourceSegment += `, ${volume}${issue ? `(${issue})` : ''}`
  }
  if (pages) {
    sourceSegment += `, ${pages}`
  }
  if (sourceSegment && !sourceSegment.endsWith('.')) {
    sourceSegment += '.'
  }

  const linkSegment = paper.resolvedUrl ? ` ${paper.resolvedUrl}` : ''

  return `${authorSegment} ${yearSegment} ${titleClean}. ${sourceSegment}${linkSegment}`.replace(
    /\s+/g,
    ' ',
  ).trim()
}

/**
 * Formats a citation in Vancouver (ICMJE) style.
 */
export function formatCitationVancouver(paper: PaperItem): string {
  const validAuthors = paper.authors.map(formatVancouverAuthor).filter(Boolean)
  let authorSegment = 'Unknown Author.'

  if (validAuthors.length === 1) {
    authorSegment = `${validAuthors[0]}.`
  } else if (validAuthors.length >= 2 && validAuthors.length <= 6) {
    authorSegment = `${validAuthors.join(', ')}.`
  } else if (validAuthors.length > 6) {
    authorSegment = `${validAuthors.slice(0, 6).join(', ')}, et al.`
  }

  const titleClean = paper.title.trim().replace(/\.$/, '')
  const journalClean = paper.journalName.trim()
  const yearPart = paper.publicationYear ? `${paper.publicationYear}` : 'n.d.'

  const volume = paper.biblio?.volume?.trim()
  const issue = paper.biblio?.issue?.trim()
  const pages =
    paper.biblio?.firstPage && paper.biblio?.lastPage
      ? `${paper.biblio.firstPage}-${paper.biblio.lastPage}`
      : paper.biblio?.firstPage || ''

  let biblioSuffix = `;${volume ?? ''}${issue ? `(${issue})` : ''}${pages ? `:${pages}` : ''}`
  if (biblioSuffix === ';') {
    biblioSuffix = ''
  }

  const doiClean = paper.doi
    ? paper.doi.replace(/^https?:\/\/doi\.org\//i, '').trim()
    : null
  const doiSegment = doiClean
    ? ` doi:${doiClean}.`
    : paper.resolvedUrl
      ? ` Available from: ${paper.resolvedUrl}`
      : ''

  return `${authorSegment} ${titleClean}. ${journalClean}. ${yearPart}${biblioSuffix}.${doiSegment}`
    .replace(/\s+/g, ' ')
    .trim()
}

export function formatCitation(paper: PaperItem, format: CitationFormat): string {
  return format === 'apa'
    ? formatCitationAPA(paper)
    : formatCitationVancouver(paper)
}
