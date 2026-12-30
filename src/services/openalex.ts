import type {
  OpenAlexResponse,
  OpenAlexWork,
  PaperItem,
  ScimagoDataset,
  ScimagoJournal,
  TciDataset,
  TciJournal,
} from '../types/paper'
import { reconstructAbstract } from '../utils/abstract'
import {
  MAX_FORENSIC_FILTER_ISSNS,
  matchScimagoJournal,
  matchTciJournal,
  normalizeIssn,
} from '../utils/issn'
import { isLocalhostHostname, resolvePaperUrl } from '../utils/url'
import { APP_BUILD_ID } from '../utils/version'
import { DEFAULT_CACHE_TTL_MS, getCachedValue, setCachedValue } from './cache'

export const OPENALEX_PROXY_ENDPOINT = '/api/openalex'
export const OPENALEX_DIRECT_ENDPOINT = 'https://api.openalex.org/works'
export const DEFAULT_PER_PAGE = 10

export class OpenAlexError extends Error {
  readonly status: number | null
  readonly isRateLimit: boolean

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'OpenAlexError'
    this.status = status
    this.isRateLimit = status === 429
  }
}

export interface SearchWorksOptions {
  search?: string
  filters?: string[]
  sort?: string
  page?: number
  perPage?: number
  signal?: AbortSignal
  bypassCache?: boolean
  scimagoIndex?: Map<string, ScimagoJournal>
  tciIndex?: Map<string, TciJournal>
  /** Optional hostname override for deterministic unit testing (defaults to window.location.hostname) */
  hostname?: string
}

export interface SearchWorksResult {
  papers: PaperItem[]
  totalCount: number
  page: number
  perPage: number
  fromCache: boolean
}

/**
 * Defensively caps primary_location.source.issn filter values to MAX_FORENSIC_FILTER_ISSNS (40)
 * so large SCImago JSON upgrades never trigger HTTP 400 / 414 URI Too Long errors.
 */
export function capIssnFilters(
  filters: string[] | undefined,
  maxIssns: number = MAX_FORENSIC_FILTER_ISSNS,
): string[] {
  if (!filters || filters.length === 0) {
    return []
  }
  return filters.map((clause) => {
    const prefix = 'primary_location.source.issn:'
    if (!clause.startsWith(prefix)) {
      return clause
    }
    const rawList = clause
      .slice(prefix.length)
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
    const uniqueCapped = Array.from(new Set(rawList)).slice(0, maxIssns)
    return `${prefix}${uniqueCapped.join('|')}`
  })
}

function buildCoreQueryParams(options: {
  search?: string
  filters?: string[]
  sort?: string
  page?: number
  perPage?: number
}): URLSearchParams {
  const params = new URLSearchParams()
  const trimmedSearch = options.search?.trim()
  if (trimmedSearch) {
    params.set('search', trimmedSearch)
  }
  const safeFilters = capIssnFilters(options.filters)
  if (safeFilters.length > 0) {
    params.set('filter', safeFilters.join(','))
  }
  if (options.sort) {
    params.set('sort', options.sort)
  }
  params.set('page', String(options.page ?? 1))
  params.set('per-page', String(options.perPage ?? DEFAULT_PER_PAGE))
  return params
}

/**
 * Builds the default Cloudflare Pages Function proxy URL (/api/openalex).
 * Never attaches any client-side API keys.
 */
export function buildProxyOpenAlexUrl(options: {
  search?: string
  filters?: string[]
  sort?: string
  page?: number
  perPage?: number
}): string {
  const params = buildCoreQueryParams(options)
  return `${OPENALEX_PROXY_ENDPOINT}?${params.toString()}`
}

/**
 * Builds the direct OpenAlex /works fallback URL (used ONLY on localhost / 127.0.0.1
 * when /api/openalex is unavailable, such as local `vite preview` without Cloudflare Wrangler).
 */
export function buildOpenAlexUrl(options: {
  search?: string
  filters?: string[]
  sort?: string
  page?: number
  perPage?: number
  mailto?: string
}): string {
  const params = buildCoreQueryParams(options)
  const mailto = (options.mailto ?? import.meta.env.VITE_OPENALEX_MAILTO ?? '').trim()
  if (mailto) {
    params.set('mailto', mailto)
  }
  return `${OPENALEX_DIRECT_ENDPOINT}?${params.toString()}`
}

export function mapWorkToPaper(
  work: OpenAlexWork,
  scimagoIndex: Map<string, ScimagoJournal>,
  tciIndex: Map<string, TciJournal>,
): PaperItem {
  const authors = (work.authorships ?? [])
    .map((a) => a.author?.display_name?.trim() ?? '')
    .filter(Boolean)

  const source = work.primary_location?.source
  const rawIssns = source?.issn ?? []
  const issnL = source?.issn_l ?? null
  const normalizedIssns = rawIssns
    .map((v) => normalizeIssn(v))
    .filter((v): v is string => v !== null)

  const scimagoMatch = matchScimagoJournal(rawIssns, issnL, scimagoIndex)
  const tciMatch = matchTciJournal(rawIssns, issnL, tciIndex)

  const title = (work.title || work.display_name || 'Untitled Paper').trim()
  const journalName =
    source?.display_name?.trim() ||
    scimagoMatch?.title ||
    tciMatch?.title ||
    'ไม่ระบุชื่อวารสาร'

  return {
    id: work.id,
    title,
    authors,
    publicationYear: work.publication_year ?? null,
    journalName,
    issns: normalizedIssns,
    issnL: normalizeIssn(issnL),
    citedByCount: typeof work.cited_by_count === 'number' ? work.cited_by_count : 0,
    isOpenAccess: Boolean(work.open_access?.is_oa),
    doi: work.doi ?? null,
    resolvedUrl: resolvePaperUrl(
      work.doi,
      work.primary_location?.landing_page_url ?? work.open_access?.oa_url,
    ),
    abstractText: reconstructAbstract(work.abstract_inverted_index),
    scimagoMatch,
    tciMatch,
    type: work.type ?? null,
    biblio: work.biblio
      ? {
          volume: work.biblio.volume ?? null,
          issue: work.biblio.issue ?? null,
          firstPage: work.biblio.first_page ?? null,
          lastPage: work.biblio.last_page ?? null,
        }
      : undefined,
  }
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}

function shouldFallbackFromProxy(response: Response): boolean {
  if (response.status === 404) {
    return true
  }
  // In local vite dev/preview without Wrangler, /api/openalex may return SPA index.html (200 text/html)
  const contentType = response.headers?.get?.('content-type')?.toLowerCase() ?? ''
  if (response.ok && contentType.includes('text/html')) {
    return true
  }
  return false
}

async function fetchWithProxyFallback(
  proxyUrl: string,
  directUrl: string,
  signal?: AbortSignal,
  hostname?: string,
): Promise<Response> {
  const allowLocalFallback = isLocalhostHostname(hostname)
  let proxyResponse: Response | null = null

  try {
    proxyResponse = await fetch(proxyUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    if (!allowLocalFallback) {
      throw new OpenAlexError(
        'ไม่สามารถเชื่อมต่อฐานข้อมูล OpenAlex ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
        null,
      )
    }
    proxyResponse = null
  }

  if (proxyResponse && !shouldFallbackFromProxy(proxyResponse)) {
    return proxyResponse
  }

  // Strictly block silent unauthenticated browser fallback to api.openalex.org on non-localhost hostnames
  if (!allowLocalFallback) {
    const status = proxyResponse?.status === 404 ? 404 : 502
    throw new OpenAlexError(
      `ไม่สามารถเชื่อมต่อบริการค้นหาได้ในขณะนี้ (รหัสสถานะ ${status}) กรุณาลองใหม่อีกครั้ง`,
      status,
    )
  }

  try {
    return await fetch(directUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (err) {
    if (isAbortError(err)) {
      throw err
    }
    throw new OpenAlexError(
      'ไม่สามารถเชื่อมต่อฐานข้อมูล OpenAlex ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
      null,
    )
  }
}

export async function searchOpenAlexWorks(
  options: SearchWorksOptions,
): Promise<SearchWorksResult> {
  const page = options.page ?? 1
  const perPage = options.perPage ?? DEFAULT_PER_PAGE
  const scimagoIndex = options.scimagoIndex ?? new Map<string, ScimagoJournal>()
  const tciIndex = options.tciIndex ?? new Map<string, TciJournal>()

  const proxyUrl = buildProxyOpenAlexUrl({
    search: options.search,
    filters: options.filters,
    sort: options.sort,
    page,
    perPage,
  })
  const directUrl = buildOpenAlexUrl({
    search: options.search,
    filters: options.filters,
    sort: options.sort,
    page,
    perPage,
  })

  // Normalize session cache key on proxy URL (contains no secrets or emails)
  const cacheKey = proxyUrl

  if (!options.bypassCache) {
    const cached = getCachedValue<OpenAlexResponse>(cacheKey)
    if (cached) {
      return {
        papers: (cached.results ?? []).map((w) =>
          mapWorkToPaper(w, scimagoIndex, tciIndex),
        ),
        totalCount: cached.meta?.count ?? 0,
        page: cached.meta?.page ?? page,
        perPage: cached.meta?.per_page ?? perPage,
        fromCache: true,
      }
    }
  }

  const response = await fetchWithProxyFallback(
    proxyUrl,
    directUrl,
    options.signal,
    options.hostname,
  )

  if (!response.ok) {
    if (response.status === 429) {
      let isDailyBudget = false
      try {
        const body = (await response.json()) as { reason?: string }
        isDailyBudget = body?.reason === 'daily_budget'
      } catch {
        // Ignore JSON parsing failure on error body
      }
      throw new OpenAlexError(
        isDailyBudget
          ? 'โควต้าฟรีประจำวันของเครือข่ายนี้บน OpenAlex เต็มชั่วคราว (HTTP 429) กรุณาลองใหม่ภายหลัง หรือให้ผู้ดูแลระบบตั้งค่า OpenAlex API Key ฝั่งเซิร์ฟเวอร์ (Cloudflare Pages Secret: OPENALEX_API_KEY)'
          : 'ขณะนี้มีการค้นหาเข้าสู่ฐานข้อมูล OpenAlex เป็นจำนวนมาก (HTTP 429) กรุณารอสักครู่แล้วกดลองใหม่อีกครั้ง',
        429,
      )
    }
    throw new OpenAlexError(
      `เกิดข้อผิดพลาดจากฐานข้อมูล OpenAlex (รหัสสถานะ ${response.status}) กรุณาลองใหม่อีกครั้ง`,
      response.status,
    )
  }

  const data = (await response.json()) as OpenAlexResponse
  setCachedValue(cacheKey, data, DEFAULT_CACHE_TTL_MS)

  return {
    papers: (data.results ?? []).map((w) => mapWorkToPaper(w, scimagoIndex, tciIndex)),
    totalCount: data.meta?.count ?? 0,
    page: data.meta?.page ?? page,
    perPage: data.meta?.per_page ?? perPage,
    fromCache: false,
  }
}

export async function loadJournalDatasets(
  buildId: string = APP_BUILD_ID,
): Promise<{
  scimago: ScimagoDataset
  tci: TciDataset
}> {
  const versionParam = encodeURIComponent(buildId)
  const [scimagoRes, tciRes] = await Promise.all([
    fetch(`/data/scimago_forensic.json?v=${versionParam}`, { cache: 'no-cache' }),
    fetch(`/data/tci_journals.json?v=${versionParam}`, { cache: 'no-cache' }),
  ])

  if (!scimagoRes.ok || !tciRes.ok) {
    throw new Error('ไม่สามารถโหลดชุดข้อมูลการจัดอันดับวารสาร SCImago / TCI ได้')
  }

  const [scimago, tci] = (await Promise.all([
    scimagoRes.json(),
    tciRes.json(),
  ])) as [ScimagoDataset, TciDataset]

  return { scimago, tci }
}
