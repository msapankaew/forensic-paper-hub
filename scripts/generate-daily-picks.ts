import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import scimagoRaw from '../public/data/scimago_forensic.json'
import tciRaw from '../public/data/tci_journals.json'
import {
  DAILY_PICKS_FALLBACK_EN_WORKS,
  DAILY_PICKS_FALLBACK_TH_OTHER_WORKS,
} from '../src/data/dailyPicksFallback'
import { THAIJO_DAILY_POOL } from '../src/data/thaijoDailyPool'
import type {
  DailyPicksResponse,
  DailyPicksSource,
  OpenAlexResponse,
  OpenAlexWork,
  ScimagoDataset,
  TciDataset,
} from '../src/types/paper'
import {
  buildEnDailyPicksQueryParams,
  buildThOtherForensicDailyPicksQueryParams,
  buildThThaijoDailyPicksQueryParams,
  countSearchBooleanOperators,
  extractYearFromDateISO,
  formatThaiDateFromISO,
  getBangkokDateISO,
  hasThaiScript,
  rankDailyCandidates,
  selectDailyCuratedPicks,
  selectThaiDailyPicks,
} from '../src/utils/dailyRanking'
import { buildScimagoIndex, buildTciIndex } from '../src/utils/issn'

const OPENALEX_UPSTREAM_WORKS_URL = 'https://api.openalex.org/works'
export const GENERATOR_USER_AGENT = 'ForensicPaperHub/1.0 (SUT Forensic Lab)'
export const GENERATOR_SEQUENTIAL_GAP_MS = 250
export const GENERATOR_RETRY_BACKOFF_MS = 1000
const TRANSIENT_RETRY_STATUSES = new Set([429, 503])

const SCIMAGO_DATASET = scimagoRaw as ScimagoDataset
const TCI_DATASET = tciRaw as TciDataset
const SCIMAGO_INDEX = buildScimagoIndex(SCIMAGO_DATASET)
const TCI_INDEX = buildTciIndex(TCI_DATASET)

export interface GenerateDailyPicksOptions {
  now?: Date
  apiKey?: string
  mailto?: string
  fetchImpl?: typeof fetch
  sleepImpl?: (ms: number) => Promise<void>
  sequentialGapMs?: number
  retryBackoffMs?: number
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function scrubSecret(text: string, secret?: string): string {
  const trimmed = secret?.trim()
  if (!trimmed) {
    return text
  }
  return text.split(trimmed).join('[REDACTED]')
}

function buildUpstreamUrl(
  params: URLSearchParams,
  apiKey?: string,
  mailto?: string,
): string {
  const searchTerm = params.get('search')
  if (countSearchBooleanOperators(searchTerm) !== 0) {
    throw new Error('Daily picks query violates zero-boolean-operator invariant.')
  }

  const upstreamParams = new URLSearchParams(params)
  const cleanMailto = mailto?.trim()
  if (cleanMailto) {
    upstreamParams.set('mailto', cleanMailto)
  }
  const cleanApiKey = apiKey?.trim()
  if (cleanApiKey) {
    upstreamParams.set('api_key', cleanApiKey)
  }
  return `${OPENALEX_UPSTREAM_WORKS_URL}?${upstreamParams.toString()}`
}

class GeneratorUpstreamError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GeneratorUpstreamError'
    this.status = status
  }
}

async function fetchOpenAlexPoolOnce(
  upstreamUrl: string,
  apiKey: string | undefined,
  fetchImpl: typeof fetch,
): Promise<OpenAlexWork[]> {
  let res: Response
  try {
    res = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': GENERATOR_USER_AGENT,
      },
    })
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Network error'
    throw new GeneratorUpstreamError(
      `Unable to reach OpenAlex upstream API (${scrubSecret(rawMsg, apiKey)})`,
      502,
    )
  }

  if (res.status !== 200) {
    let message =
      res.status === 429
        ? 'OpenAlex upstream rate limit exceeded.'
        : `OpenAlex upstream HTTP ${res.status}`
    try {
      const body = (await res.json()) as Record<string, unknown>
      if (typeof body.message === 'string' && body.message.trim()) {
        message = scrubSecret(body.message, apiKey)
      } else if (typeof body.error === 'string' && body.error.trim()) {
        message = scrubSecret(body.error, apiKey)
      }
    } catch {
      // Keep sanitized default message when response body is non-JSON
    }
    throw new GeneratorUpstreamError(scrubSecret(message, apiKey), res.status)
  }

  const payload = (await res.json()) as OpenAlexResponse
  return Array.isArray(payload?.results) ? payload.results : []
}

async function fetchOpenAlexPoolWithRetry(
  params: URLSearchParams,
  apiKey: string | undefined,
  mailto: string | undefined,
  fetchImpl: typeof fetch,
  sleepImpl: (ms: number) => Promise<void>,
  retryBackoffMs: number,
): Promise<OpenAlexWork[]> {
  const upstreamUrl = buildUpstreamUrl(params, apiKey, mailto)

  try {
    return await fetchOpenAlexPoolOnce(upstreamUrl, apiKey, fetchImpl)
  } catch (err) {
    if (err instanceof GeneratorUpstreamError && TRANSIENT_RETRY_STATUSES.has(err.status)) {
      await sleepImpl(retryBackoffMs)
      return fetchOpenAlexPoolOnce(upstreamUrl, apiKey, fetchImpl)
    }
    throw err
  }
}

/**
 * Generates today's Asia/Bangkok curated picks snapshot using the exact shared
 * scoring, forensic-relevance gate, 3+2 Thai composition, and 0-boolean-operator
 * OpenAlex queries from `src/utils/dailyRanking.ts`.
 */
export async function generateDailyPicksSnapshot(
  options: GenerateDailyPicksOptions = {},
): Promise<{
  payload: DailyPicksResponse
  diagnostics: {
    enLiveSucceeded: boolean
    thThaijoLiveSucceeded: boolean
    thOtherLiveSucceeded: boolean
    enUsedFallback: boolean
    thUsedFallback: boolean
  }
}> {
  const now = options.now ?? new Date()
  const apiKey = options.apiKey ?? process.env.OPENALEX_API_KEY
  const mailto = options.mailto ?? process.env.OPENALEX_MAILTO
  const fetchImpl = options.fetchImpl ?? fetch
  const sleepImpl = options.sleepImpl ?? defaultSleep
  const sequentialGapMs = options.sequentialGapMs ?? GENERATOR_SEQUENTIAL_GAP_MS
  const retryBackoffMs = options.retryBackoffMs ?? GENERATOR_RETRY_BACKOFF_MS

  const dateISO = getBangkokDateISO(now)
  const dateTH = formatThaiDateFromISO(dateISO)
  const currentYear = extractYearFromDateISO(dateISO)

  const enParams = buildEnDailyPicksQueryParams(currentYear, SCIMAGO_DATASET)
  const thThaijoParams = buildThThaijoDailyPicksQueryParams()
  const thOtherParams = buildThOtherForensicDailyPicksQueryParams()

  // 1. Fetch EN core forensic journal pool sequentially (0 boolean operators)
  let enWorks: OpenAlexWork[] = []
  let enLiveSucceeded = false
  try {
    enWorks = await fetchOpenAlexPoolWithRetry(
      enParams,
      apiKey,
      mailto,
      fetchImpl,
      sleepImpl,
      retryBackoffMs,
    )
    enLiveSucceeded = true
  } catch (err) {
    const status = err instanceof GeneratorUpstreamError ? `HTTP ${err.status}` : 'network error'
    console.warn(`[daily-picks] EN live fetch fell back (${status}).`)
    enLiveSucceeded = false
  }

  await sleepImpl(sequentialGapMs)

  // 2. Fetch TH ThaiJO ISSN pool sequentially (0 boolean operators)
  let thThaijoLiveWorks: OpenAlexWork[] = []
  let thThaijoLiveSucceeded = false
  try {
    thThaijoLiveWorks = await fetchOpenAlexPoolWithRetry(
      thThaijoParams,
      apiKey,
      mailto,
      fetchImpl,
      sleepImpl,
      retryBackoffMs,
    )
    thThaijoLiveSucceeded = true
  } catch (err) {
    const status = err instanceof GeneratorUpstreamError ? `HTTP ${err.status}` : 'network error'
    console.warn(`[daily-picks] TH ThaiJO live fetch fell back (${status}).`)
    thThaijoLiveSucceeded = false
  }

  await sleepImpl(sequentialGapMs)

  // 3. Fetch TH Other Forensic pool sequentially (0 boolean operators)
  let thOtherLiveWorks: OpenAlexWork[] = []
  let thOtherLiveSucceeded = false
  try {
    thOtherLiveWorks = await fetchOpenAlexPoolWithRetry(
      thOtherParams,
      apiKey,
      mailto,
      fetchImpl,
      sleepImpl,
      retryBackoffMs,
    )
    thOtherLiveSucceeded = true
  } catch (err) {
    const status = err instanceof GeneratorUpstreamError ? `HTTP ${err.status}` : 'network error'
    console.warn(`[daily-picks] TH Other live fetch fell back (${status}).`)
    thOtherLiveSucceeded = false
  }

  // Score & rotate EN picks, gracefully falling back if live pool returned < 5 valid papers
  let enUsedFallback = false
  let enPapers = enLiveSucceeded
    ? selectDailyCuratedPicks(enWorks, {
        dateISO,
        pool: 'en',
        count: 5,
        scimagoIndex: SCIMAGO_INDEX,
        tciIndex: TCI_INDEX,
      })
    : []

  if (enPapers.length < 5) {
    enUsedFallback = true
    enPapers = selectDailyCuratedPicks(DAILY_PICKS_FALLBACK_EN_WORKS, {
      dateISO,
      pool: 'en',
      count: 5,
      scimagoIndex: SCIMAGO_INDEX,
      tciIndex: TCI_INDEX,
    })
  }

  // Score & compose exact 3 Thai-script ThaiJO + 2 other Thai forensic picks
  const liveOtherRelevantCount = thOtherLiveSucceeded
    ? rankDailyCandidates(thOtherLiveWorks, {
        pool: 'th',
        currentYear,
        scimagoIndex: SCIMAGO_INDEX,
        tciIndex: TCI_INDEX,
        langBucket: 'th-other',
      }).length
    : 0

  const thUsedFallback =
    !thThaijoLiveSucceeded || !thOtherLiveSucceeded || liveOtherRelevantCount < 2

  const thPapers = selectThaiDailyPicks({
    dateISO,
    scimagoIndex: SCIMAGO_INDEX,
    tciIndex: TCI_INDEX,
    thaijoLiveWorks: thThaijoLiveSucceeded ? thThaijoLiveWorks : [],
    thaijoCuratedPool: THAIJO_DAILY_POOL,
    otherThaiLiveWorks: thOtherLiveSucceeded ? thOtherLiveWorks : [],
    otherThaiFallbackPool: DAILY_PICKS_FALLBACK_TH_OTHER_WORKS,
  })

  const usedFallback = enUsedFallback || thUsedFallback
  const source: DailyPicksSource = usedFallback ? 'fallback' : 'static'

  const payload: DailyPicksResponse = {
    dateISO,
    dateTH,
    generatedAt: now.toISOString(),
    source,
    enPapers,
    thPapers,
  }

  return {
    payload,
    diagnostics: {
      enLiveSucceeded,
      thThaijoLiveSucceeded,
      thOtherLiveSucceeded,
      enUsedFallback,
      thUsedFallback,
    },
  }
}

async function main(): Promise<void> {
  const __filename = fileURLToPath(import.meta.url)
  const __dirname = path.dirname(__filename)
  const outputPath = path.resolve(__dirname, '../public/data/daily_picks.json')

  const apiKey = process.env.OPENALEX_API_KEY?.trim()
  const { payload, diagnostics } = await generateDailyPicksSnapshot()

  if (payload.enPapers.length !== 5 || payload.thPapers.length !== 5) {
    throw new Error(
      `Invalid snapshot paper counts: en=${payload.enPapers.length}, th=${payload.thPapers.length}`,
    )
  }

  const thaiScriptCount = payload.thPapers.slice(0, 3).filter((p) => hasThaiScript(p.title)).length
  if (thaiScriptCount !== 3) {
    throw new Error(`Expected 3 Thai-script ThaiJO titles, found ${thaiScriptCount}`)
  }

  const serialized = `${JSON.stringify(payload, null, 2)}\n`

  if (apiKey && serialized.includes(apiKey)) {
    throw new Error('Refusing to write daily_picks.json: secret detected in serialized payload.')
  }
  if (/api_key=|OPENALEX_API_KEY/i.test(serialized)) {
    throw new Error('Refusing to write daily_picks.json: api_key marker detected in payload.')
  }

  mkdirSync(path.dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, serialized, 'utf8')

  console.log(
    `[daily-picks] Generated public/data/daily_picks.json for ${payload.dateISO} (${payload.dateTH}) | source=${payload.source} | en=${payload.enPapers.length} | th=${payload.thPapers.length} (thaijo=3, other=2) | live(en=${diagnostics.enLiveSucceeded}, thaijo=${diagnostics.thThaijoLiveSucceeded}, other=${diagnostics.thOtherLiveSucceeded})`,
  )
}

const currentFile = fileURLToPath(import.meta.url)
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : ''
if (invokedFile === currentFile) {
  main().catch((err) => {
    const rawMsg = err instanceof Error ? err.message : String(err)
    console.error(`[daily-picks] Generation failed: ${scrubSecret(rawMsg, process.env.OPENALEX_API_KEY)}`)
    process.exit(1)
  })
}
