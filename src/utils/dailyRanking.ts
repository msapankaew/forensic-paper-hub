import type {
  DailyPick,
  ForensicTrackId,
  OpenAlexWork,
  PaperItem,
  Quartile,
  ScimagoDataset,
  ScimagoJournal,
  TciJournal,
  ThaiDailyLangBucket,
} from '../types/paper'
import { reconstructAbstract } from './abstract'
import {
  collectForensicFilterIssns,
  matchScimagoJournal,
  matchTciJournal,
  normalizeIssn,
} from './issn'
import { isThaiJoUrl, resolvePaperUrl } from './url'

export type DailyPool = 'en' | 'th'

export interface DailyScoreBreakdown {
  total: number
  journalQuality: number
  velocity: number
  recency: number
  readabilityAccess: number
}

export interface ScorePaperInput {
  pool: DailyPool
  currentYear: number
  publicationYear: number | null
  citedByCount: number
  scimagoMatch: ScimagoJournal | null
  tciMatch: TciJournal | null
  resolvedUrl: string | null
  abstractText: string | null
  isOpenAccess: boolean
  type: string | null
}

export interface SelectDailyPicksOptions {
  dateISO: string
  pool: DailyPool
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  count?: number
  maxPoolSize?: number
  backfillWorks?: OpenAlexWork[]
}

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000
const MS_PER_DAY = 86_400_000

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const

const QUARTILE_SCORES: Record<Quartile, number> = {
  Q1: 40,
  Q2: 30,
  Q3: 20,
  Q4: 10,
}

const EXCLUDED_TITLE_PREFIX_RE =
  /^(erratum|corrigendum|retraction(\s+notice)?|retracted|letter\s+to\s+the\s+editor|editorial|reply\s+to)\b/i

interface TrackKeywordRule {
  pattern: string
  enKeyword: string
  thKeyword: string
}

interface ForensicTrackDefinition {
  id: ForensicTrackId
  label: string
  defaultEnKeyword: string
  defaultThKeyword: string
  rules: TrackKeywordRule[]
}

/**
 * 6 Forensic Lab tracks ordered from most specific to broadest so specific topics
 * (e.g. Shedder Status, Latent DNA Visualization) take priority over generic Forensic Genetics.
 */
export const FORENSIC_TRACK_DEFINITIONS: ForensicTrackDefinition[] = [
  {
    id: 'shedder-status',
    label: 'Shedder Status',
    defaultEnKeyword: 'shedder status',
    defaultThKeyword: 'การหลุดลอกของเซลล์',
    rules: [
      { pattern: 'shedder status', enKeyword: 'shedder status', thKeyword: 'Shedder' },
      { pattern: 'shedder propensity', enKeyword: 'shedder propensity', thKeyword: 'Shedder' },
      { pattern: 'dna shedding', enKeyword: 'DNA shedding', thKeyword: 'การหลุดลอกของเซลล์' },
      { pattern: 'shedder', enKeyword: 'shedder status', thKeyword: 'Shedder' },
      { pattern: 'cellular deposition', enKeyword: 'cellular deposition', thKeyword: 'การหลุดลอกของเซลล์' },
      { pattern: 'epithelial cell', enKeyword: 'epithelial cells', thKeyword: 'เซลล์เยื่อบุผิว' },
      { pattern: 'corneocyte', enKeyword: 'corneocyte', thKeyword: 'เซลล์เยื่อบุผิว' },
      { pattern: 'hand washing', enKeyword: 'hand washing', thKeyword: 'ดีเอ็นเอสัมผัส' },
      { pattern: 'sebaceous', enKeyword: 'sebaceous', thKeyword: 'รอยลายนิ้วมือแฝง' },
      { pattern: 'การหลุดลอกของเซลล์', enKeyword: 'shedder status', thKeyword: 'การหลุดลอกของเซลล์' },
      { pattern: 'เซลล์เยื่อบุผิว', enKeyword: 'epithelial cells', thKeyword: 'เซลล์เยื่อบุผิว' },
    ],
  },
  {
    id: 'latent-visualization',
    label: 'Latent DNA Visualization',
    defaultEnKeyword: 'latent DNA',
    defaultThKeyword: 'ดีเอ็นเอแฝง',
    rules: [
      { pattern: 'diamond nucleic acid dye', enKeyword: 'Diamond Dye', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'diamond dye', enKeyword: 'Diamond Dye', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'latent dna', enKeyword: 'latent DNA', thKeyword: 'ดีเอ็นเอแฝง' },
      { pattern: 'fluorescent dye', enKeyword: 'fluorescent dye', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'nucleic acid dye', enKeyword: 'nucleic acid dye', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'sybr green', enKeyword: 'SYBR Green', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'visualization', enKeyword: 'latent DNA', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'visualisation', enKeyword: 'latent DNA', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'staining', enKeyword: 'fluorescent dye', thKeyword: 'สีย้อมเรืองแสง' },
      { pattern: 'สารพันธุกรรมแฝง', enKeyword: 'latent DNA', thKeyword: 'สารพันธุกรรมแฝง' },
      { pattern: 'ดีเอ็นเอแฝง', enKeyword: 'latent DNA', thKeyword: 'ดีเอ็นเอแฝง' },
      { pattern: 'สีย้อมเรืองแสง', enKeyword: 'fluorescent dye', thKeyword: 'สีย้อมเรืองแสง' },
    ],
  },
  {
    id: 'transfer-persistence',
    label: 'DNA Transfer & Persistence',
    defaultEnKeyword: 'DNA transfer',
    defaultThKeyword: 'การถ่ายทอดดีเอ็นเอ',
    rules: [
      { pattern: 'secondary transfer', enKeyword: 'secondary transfer', thKeyword: 'Secondary transfer' },
      { pattern: 'tertiary transfer', enKeyword: 'DNA transfer', thKeyword: 'การถ่ายทอดดีเอ็นเอ' },
      { pattern: 'dna transfer', enKeyword: 'DNA transfer', thKeyword: 'การถ่ายทอดดีเอ็นเอ' },
      { pattern: 'dna persistence', enKeyword: 'DNA persistence', thKeyword: 'การคงอยู่ของดีเอ็นเอ' },
      { pattern: 'dna prevalence', enKeyword: 'DNA prevalence', thKeyword: 'การถ่ายทอดดีเอ็นเอ' },
      { pattern: 'background dna', enKeyword: 'background DNA', thKeyword: 'การปนเปื้อนดีเอ็นเอ' },
      { pattern: 'activity level', enKeyword: 'activity level', thKeyword: 'DNA transfer' },
      { pattern: 'bayesian network', enKeyword: 'Bayesian network', thKeyword: 'DNA transfer' },
      { pattern: 'contamination', enKeyword: 'contamination', thKeyword: 'การปนเปื้อนดีเอ็นเอ' },
      { pattern: 'persistence', enKeyword: 'DNA persistence', thKeyword: 'การคงอยู่ของดีเอ็นเอ' },
      { pattern: 'transfer', enKeyword: 'DNA transfer', thKeyword: 'การถ่ายทอดดีเอ็นเอ' },
      { pattern: 'การถ่ายทอดดีเอ็นเอ', enKeyword: 'DNA transfer', thKeyword: 'การถ่ายทอดดีเอ็นเอ' },
      { pattern: 'การปนเปื้อนดีเอ็นเอ', enKeyword: 'contamination', thKeyword: 'การปนเปื้อนดีเอ็นเอ' },
      { pattern: 'การคงอยู่ของดีเอ็นเอ', enKeyword: 'DNA persistence', thKeyword: 'การคงอยู่ของดีเอ็นเอ' },
    ],
  },
  {
    id: 'direct-pcr-collection',
    label: 'Direct PCR / Collection',
    defaultEnKeyword: 'direct PCR',
    defaultThKeyword: 'การเก็บตัวอย่างดีเอ็นเอ',
    rules: [
      { pattern: 'direct pcr', enKeyword: 'direct PCR', thKeyword: 'Direct PCR' },
      { pattern: 'double swab', enKeyword: 'double swab', thKeyword: 'Double swab' },
      { pattern: 'tape-lift', enKeyword: 'tape-lift', thKeyword: 'Tape-lift' },
      { pattern: 'tape lift', enKeyword: 'tape-lift', thKeyword: 'Tape-lift' },
      { pattern: 'adhesive tape', enKeyword: 'adhesive tape', thKeyword: 'Tape-lift' },
      { pattern: 'flocked swab', enKeyword: 'nylon flocked swab', thKeyword: 'การเก็บตัวอย่างดีเอ็นเอ' },
      { pattern: 'cotton swab', enKeyword: 'cotton swab', thKeyword: 'การเก็บตัวอย่างดีเอ็นเอ' },
      { pattern: 'swabbing', enKeyword: 'double swab', thKeyword: 'การเก็บตัวอย่างดีเอ็นเอ' },
      { pattern: 'dna recovery', enKeyword: 'DNA recovery', thKeyword: 'การเก็บตัวอย่างดีเอ็นเอ' },
      { pattern: 'dna extraction', enKeyword: 'DNA extraction', thKeyword: 'การสกัดดีเอ็นเอ' },
      { pattern: 'low template', enKeyword: 'low template DNA', thKeyword: 'ดีเอ็นเอปริมาณน้อย' },
      { pattern: 'การเก็บตัวอย่างดีเอ็นเอ', enKeyword: 'DNA recovery', thKeyword: 'การเก็บตัวอย่างดีเอ็นเอ' },
      { pattern: 'การสกัดดีเอ็นเอ', enKeyword: 'DNA extraction', thKeyword: 'การสกัดดีเอ็นเอ' },
      { pattern: 'วัตถุพยานชีวภาพ', enKeyword: 'DNA recovery', thKeyword: 'วัตถุพยานชีวภาพ' },
      { pattern: 'คราบชีวภาพ', enKeyword: 'DNA extraction', thKeyword: 'คราบชีวภาพ' },
    ],
  },
  {
    id: 'touch-dna',
    label: 'Touch DNA',
    defaultEnKeyword: 'touch DNA',
    defaultThKeyword: 'ดีเอ็นเอสัมผัส',
    rules: [
      { pattern: 'touch dna', enKeyword: 'touch DNA', thKeyword: 'ดีเอ็นเอสัมผัส' },
      { pattern: 'trace dna', enKeyword: 'trace DNA', thKeyword: 'ดีเอ็นเอปริมาณน้อย' },
      { pattern: 'fingermark', enKeyword: 'fingermark', thKeyword: 'รอยลายนิ้วมือแฝง' },
      { pattern: 'fingerprint', enKeyword: 'fingerprint', thKeyword: 'รอยลายนิ้วมือแฝง' },
      { pattern: 'cyanoacrylate', enKeyword: 'cyanoacrylate', thKeyword: 'รอยลายนิ้วมือแฝง' },
      { pattern: 'lip-print', enKeyword: 'lip-print', thKeyword: 'ดีเอ็นเอสัมผัส' },
      { pattern: 'cartridge case', enKeyword: 'cartridge case', thKeyword: 'Touch DNA' },
      { pattern: 'post-blast', enKeyword: 'post-blast', thKeyword: 'Touch DNA' },
      { pattern: 'ดีเอ็นเอสัมผัส', enKeyword: 'touch DNA', thKeyword: 'ดีเอ็นเอสัมผัส' },
      { pattern: 'ดีเอ็นเอปริมาณน้อย', enKeyword: 'trace DNA', thKeyword: 'ดีเอ็นเอปริมาณน้อย' },
      { pattern: 'รอยลายนิ้วมือแฝง', enKeyword: 'fingermark', thKeyword: 'รอยลายนิ้วมือแฝง' },
      { pattern: 'ลายนิ้วมือแฝง', enKeyword: 'fingermark', thKeyword: 'ลายนิ้วมือแฝง' },
      { pattern: 'ลายนิ้วมือ', enKeyword: 'fingerprint', thKeyword: 'รอยลายนิ้วมือแฝง' },
    ],
  },
  {
    id: 'forensic-genetics',
    label: 'Forensic Genetics',
    defaultEnKeyword: 'STR profiling',
    defaultThKeyword: 'นิติวิทยาศาสตร์',
    rules: [
      { pattern: 'massively parallel sequencing', enKeyword: 'massively parallel sequencing', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'forensic dna phenotyping', enKeyword: 'forensic DNA phenotyping', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'probabilistic genotyping', enKeyword: 'probabilistic genotyping', thKeyword: 'STR' },
      { pattern: 'wildlife forensic', enKeyword: 'wildlife forensic', thKeyword: 'นิติวิทยาศาสตร์สัตว์ป่า' },
      { pattern: 'species identification', enKeyword: 'species identification', thKeyword: 'การจำแนกชนิดสัตว์' },
      { pattern: 'dna barcoding', enKeyword: 'DNA barcoding', thKeyword: 'การจำแนกชนิดสัตว์' },
      { pattern: 'str profiling', enKeyword: 'STR profiling', thKeyword: 'STR' },
      { pattern: 'y-str', enKeyword: 'Y-STR', thKeyword: 'STR' },
      { pattern: 'short tandem repeat', enKeyword: 'STR profiling', thKeyword: 'STR' },
      { pattern: 'dna mixture', enKeyword: 'DNA mixture', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'mtdna', enKeyword: 'mtDNA', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'forensic toxicology', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'toxicology', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'forensic genetics', enKeyword: 'STR profiling', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'เขม่าดินปืน', enKeyword: 'gunshot residue', thKeyword: 'เขม่าดินปืน' },
      { pattern: 'อาวุธปืน', enKeyword: 'ballistics', thKeyword: 'อาวุธปืน' },
      { pattern: 'ปลอกกระสุน', enKeyword: 'ballistics', thKeyword: 'อาวุธปืน' },
      { pattern: 'พยานหลักฐานอิเล็กทรอนิกส์', enKeyword: 'digital forensics', thKeyword: 'พยานหลักฐานอิเล็กทรอนิกส์' },
      { pattern: 'คลาวด์ดิจิทัล', enKeyword: 'digital forensics', thKeyword: 'พยานหลักฐานอิเล็กทรอนิกส์' },
      { pattern: 'ชันสูตร', enKeyword: 'autopsy', thKeyword: 'นิติเวชศาสตร์' },
      { pattern: 'ศพนิรนาม', enKeyword: 'forensic anthropology', thKeyword: 'นิติเวชศาสตร์' },
      { pattern: 'นิติพันธุศาสตร์', enKeyword: 'STR profiling', thKeyword: 'นิติพันธุศาสตร์' },
      { pattern: 'นิติพิษวิทยา', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'พิษวิทยา', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'ยาเสพติด', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'กระท่อม', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'กัญชา', enKeyword: 'forensic toxicology', thKeyword: 'นิติพิษวิทยา' },
      { pattern: 'นิติเวชศาสตร์', enKeyword: 'forensic', thKeyword: 'นิติเวชศาสตร์' },
      { pattern: 'นิติวิทยาศาสตร์สัตว์ป่า', enKeyword: 'wildlife forensic', thKeyword: 'นิติวิทยาศาสตร์สัตว์ป่า' },
      { pattern: 'สัตว์ป่าของกลาง', enKeyword: 'wildlife forensic', thKeyword: 'นิติวิทยาศาสตร์สัตว์ป่า' },
      { pattern: 'การตรวจพิสูจน์บุคคล', enKeyword: 'STR profiling', thKeyword: 'การตรวจพิสูจน์บุคคล' },
      { pattern: 'พยานหลักฐาน', enKeyword: 'forensic evidence', thKeyword: 'พยานหลักฐานทางนิติวิทยาศาสตร์' },
      { pattern: 'นิติวิทยาศาสตร์', enKeyword: 'forensic', thKeyword: 'นิติวิทยาศาสตร์' },
      { pattern: 'forensic', enKeyword: 'forensic', thKeyword: 'นิติวิทยาศาสตร์' },
    ],
  },
]

const TRACK_ORDER = FORENSIC_TRACK_DEFINITIONS.map((t) => t.id)

export const DAILY_PICKS_OPENALEX_SELECT = [
  'id',
  'doi',
  'title',
  'display_name',
  'publication_year',
  'publication_date',
  'type',
  'is_retracted',
  'cited_by_count',
  'open_access',
  'primary_location',
  'authorships',
  'abstract_inverted_index',
  'topics',
  'biblio',
].join(',')

const THAI_SCRIPT_RE = /[ก-๙]/

/**
 * Returns true if the provided string contains at least one Thai script character (`ก-๙`).
 */
export function hasThaiScript(text: string | null | undefined): boolean {
  return typeof text === 'string' && THAI_SCRIPT_RE.test(text)
}

/**
 * Core Thai & international forensic/criminology/toxicology normalized ISSNs
 * recognized even when `scimagoIndex` is not supplied to `isForensicRelevant()`.
 */
const CORE_FORENSIC_JOURNAL_ISSNS = new Set<string>([
  // Thai core forensic / toxicology / justice journals
  '24082430',
  '26730588',
  '0857264X',
  '26976307',
  '29852595',
  '29852609',
  // Major SCImago core forensic journals
  '18724973',
  '18780326',
  '03790738',
  '18726283',
  '00443433',
  '09379827',
  '14371596',
  '00221198',
  '15564029',
  '13550306',
  '18764452',
  '1547769X',
  '15562891',
  '2589871X',
  '1752928X',
  '18787487',
  '20961790',
  '24711411',
  '13446223',
  '18734162',
  '25739468',
  '00258024',
  '20421818',
  '2090536X',
  '01957910',
  '12218618',
  '24681709',
  '01464760',
  '19452403',
  '19427603',
  '19427611',
  '18608965',
  '18608973',
])

const EXPLICIT_FORENSIC_TITLE_OVERRIDE_RE =
  /\bforensic\w*\b|นิติวิทยา|นิติเวช|อาชญาวิทยา/i

const HARD_NOISE_EXCLUSION_RE =
  /\b(mycosphere|fungal|fungi|mycolog\w*|phylogenom\w*|sordariomycetes|novel\s+species|lignocellulosic|biomass|bioproducts?|botany|botanical|agronomy|crops?|cropping|aquaculture|fisher(?:y|ies))\b/i

const FORENSIC_SIGNAL_EN_RE =
  /\b(forensic\w*|criminolog\w*|criminalistics|postmortem|post-mortem|autopsy|crime\s+scene|fingermarks?|fingerprints?|touch\s+dna|trace\s+dna|shedder|latent\s+dna|bloodstain\w*|ballistic\w*|gunshot\s+residue|homicide|toxicolog\w*|str\s+typing|str\s+profiling|y-str|x-str|dna\s+profiling|legal\s+medicine|medicolegal|medico-legal|questioned\s+document\w*|sexual\s+assault\s+evidence|human\s+identification)\b/i

const FORENSIC_SIGNAL_TH_RE =
  /(นิติวิทยา|นิติเวช|อาชญาวิทยา|พิษวิทยา|รอยลายนิ้วมือ|ลายนิ้วมือแฝง|ลายนิ้วมือ|ดีเอ็นเอสัมผัส|ดีเอ็นเอแฝง|พยานหลักฐาน|วัตถุพยาน|สถานที่เกิดเหตุ|ที่เกิดเหตุ|คราบเลือด|ชันสูตร|ตรวจพิสูจน์|ยาเสพติด|สารเสพติด|สารพิษ|เขม่าดินปืน|อาวุธปืน|ปลอกกระสุน|นิติพันธุศาสตร์|นิติพิษวิทยา|ศพนิรนาม|สัตว์ป่าของกลาง|สกัดดีเอ็นเอจากกระดาษซับเลือด|เก็บรักษาดีเอ็นเอ)/

/**
 * Strict, pure forensic-relevance gate & anti-noise filter.
 * Rejects non-forensic biology/mycology/agriculture/biomass noise (e.g. Mycosphere,
 * Lignocellulosic Biomass) before scoring and requires either a core forensic/criminology/
 * toxicology journal ISSN or an explicit forensic/legal-medicine/crime-evidence signal
 * in the title, abstract, or topics.
 */
export function isForensicRelevant(
  work: OpenAlexWork,
  scimagoIndex?: Map<string, ScimagoJournal>,
): boolean {
  if (!work) {
    return false
  }

  const title = (work.title || work.display_name || '').trim()
  if (!title) {
    return false
  }

  const abstractText = reconstructAbstract(work.abstract_inverted_index) ?? ''
  const source = work.primary_location?.source
  const journalName = source?.display_name?.trim() ?? ''
  const topicsText = (work.topics ?? [])
    .map((topic) => topic?.display_name?.trim() ?? '')
    .filter(Boolean)
    .join(' ')

  const combinedText = `${title} ${journalName} ${abstractText} ${topicsText}`

  // 1. Hard exclusions for mycology/agriculture/biomass noise unless title explicitly names forensic/criminology
  if (!EXPLICIT_FORENSIC_TITLE_OVERRIDE_RE.test(title)) {
    if (HARD_NOISE_EXCLUSION_RE.test(combinedText)) {
      return false
    }
  }

  // 2. Core forensic/criminology/toxicology journal check (ThaiJO + SCImago)
  const rawIssns = source?.issn ?? []
  const issnL = source?.issn_l ?? null
  const normalizedCandidates = [issnL, ...rawIssns]
    .map((value) => normalizeIssn(value))
    .filter((value): value is string => value !== null)

  for (const issn of normalizedCandidates) {
    if (CORE_FORENSIC_JOURNAL_ISSNS.has(issn)) {
      return true
    }
  }

  if (scimagoIndex) {
    const scimagoMatch = matchScimagoJournal(rawIssns, issnL, scimagoIndex)
    if (scimagoMatch?.isCoreForensic) {
      return true
    }
  }

  // 3. Explicit forensic / legal-medicine / crime-evidence signal in title, abstract, or topics
  const contentText = `${title} ${abstractText} ${topicsText}`
  return FORENSIC_SIGNAL_EN_RE.test(contentText) || FORENSIC_SIGNAL_TH_RE.test(contentText)
}

/**
 * Returns today's calendar date in Asia/Bangkok (UTC+07:00, no DST) as YYYY-MM-DD.
 */
export function getBangkokDateISO(now: Date = new Date()): string {
  const bangkok = new Date(now.getTime() + BANGKOK_OFFSET_MS)
  const y = bangkok.getUTCFullYear()
  const m = String(bangkok.getUTCMonth() + 1).padStart(2, '0')
  const d = String(bangkok.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into concise Thai Buddhist Era format, e.g. "30 ธ.ค. 2569".
 */
export function formatThaiDateFromISO(dateISO: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim())
  if (!match) {
    return dateISO
  }
  const year = Number.parseInt(match[1], 10)
  const monthIdx = Number.parseInt(match[2], 10) - 1
  const day = Number.parseInt(match[3], 10)
  const monthLabel = THAI_MONTHS_SHORT[monthIdx]
  if (!monthLabel || !Number.isFinite(year) || !Number.isFinite(day)) {
    return dateISO
  }
  return `${day} ${monthLabel} ${year + 543}`
}

/**
 * Computes a deterministic sequential integer day index (days since 1970-01-01) from YYYY-MM-DD.
 */
export function computeDayIndex(dateISO: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim())
  if (!match) {
    return 0
  }
  const year = Number.parseInt(match[1], 10)
  const month = Number.parseInt(match[2], 10)
  const day = Number.parseInt(match[3], 10)
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY)
}

export function extractYearFromDateISO(dateISO: string): number {
  const parsed = Number.parseInt(dateISO.slice(0, 4), 10)
  return Number.isFinite(parsed) && parsed >= 1900 ? parsed : new Date().getUTCFullYear()
}

/**
 * Normalizes DOI strings for strict deduplication (strips URL/prefix, lowercases).
 */
export function normalizeDoi(doi?: string | null): string | null {
  if (!doi || typeof doi !== 'string') {
    return null
  }
  const cleaned = doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim()
    .toLowerCase()
  return cleaned.length > 0 ? cleaned : null
}

function normalizeUrlForDedup(url?: string | null): string | null {
  if (!url || typeof url !== 'string') {
    return null
  }
  const cleaned = url.trim().toLowerCase().replace(/\/+$/, '')
  return cleaned.length > 0 ? cleaned : null
}

function normalizeTitleForDedup(title?: string | null): string | null {
  if (!title || typeof title !== 'string') {
    return null
  }
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
  return cleaned.length > 0 ? cleaned : null
}

/**
 * Strict eligibility check for Daily Curated Picks:
 * - Only `article` or `review`
 * - Not retracted (`is_retracted !== true`)
 * - Non-empty title (not an erratum/corrigendum/editorial/letter)
 * - Valid safe external landing URL or DOI
 */
export function isEligibleDailyWork(work: OpenAlexWork): boolean {
  if (!work || typeof work.id !== 'string' || !work.id.trim()) {
    return false
  }
  if (work.is_retracted === true) {
    return false
  }
  const normalizedType = work.type?.trim().toLowerCase() ?? ''
  if (normalizedType !== 'article' && normalizedType !== 'review') {
    return false
  }
  const title = (work.title || work.display_name || '').trim()
  if (!title || EXCLUDED_TITLE_PREFIX_RE.test(title)) {
    return false
  }
  const resolvedUrl = resolvePaperUrl(
    work.doi,
    work.primary_location?.landing_page_url ?? work.open_access?.oa_url,
  )
  return resolvedUrl !== null
}

/**
 * Transparent, strictly non-random Interest Score for Daily Curated Picks.
 */
export function scorePaperForDailyPick(input: ScorePaperInput): DailyScoreBreakdown {
  const isThaiJo = isThaiJoUrl(input.resolvedUrl)

  // 1. Journal Quality
  let journalQuality = 0
  if (input.pool === 'en') {
    if (input.scimagoMatch) {
      journalQuality += QUARTILE_SCORES[input.scimagoMatch.quartile] ?? 0
      if (input.scimagoMatch.isCoreForensic) {
        journalQuality += 15
      }
    }
  } else {
    if (input.tciMatch) {
      journalQuality += input.tciMatch.tier === 'TCI กลุ่ม 1' ? 35 : 25
    } else if (input.scimagoMatch) {
      journalQuality += QUARTILE_SCORES[input.scimagoMatch.quartile] ?? 0
      if (input.scimagoMatch.isCoreForensic) {
        journalQuality += 15
      }
    }
    if (isThaiJo) {
      journalQuality += 15
    }
  }

  // 2. Citation Velocity (recent impact, not old bias)
  let velocity = 0
  if (typeof input.publicationYear === 'number' && Number.isFinite(input.publicationYear)) {
    const ageYears = Math.max(0.5, input.currentYear - input.publicationYear + 0.5)
    const cited = Math.max(0, Number.isFinite(input.citedByCount) ? input.citedByCount : 0)
    const rawVelocity = Math.round((cited / ageYears) * 3)
    const maxVelocity = input.pool === 'en' ? 30 : 25
    velocity = Math.min(maxVelocity, rawVelocity)
  }

  // 3. Recency Bonus
  let recency = 0
  if (typeof input.publicationYear === 'number' && Number.isFinite(input.publicationYear)) {
    const age = Math.max(0, input.currentYear - input.publicationYear)
    if (age <= 1) {
      recency = 20
    } else if (age <= 2) {
      recency = 16
    } else if (age <= 3) {
      recency = 12
    } else if (age <= 5) {
      recency = 6
    } else if (input.pool === 'th' && age <= 7) {
      recency = 3
    }
  }

  // 4. Readability & Access Bonus
  let readabilityAccess = 0
  if (input.abstractText && input.abstractText.trim().length > 0) {
    readabilityAccess += 12
  }
  if (input.isOpenAccess || isThaiJo) {
    readabilityAccess += 8
  }
  if (input.type?.trim().toLowerCase() === 'review') {
    readabilityAccess += 6
  }

  return {
    total: journalQuality + velocity + recency + readabilityAccess,
    journalQuality,
    velocity,
    recency,
    readabilityAccess,
  }
}

/**
 * Classifies a paper into the best-matching Forensic Lab track and returns
 * a clean clickable search keyword (`matchedKeyword`) for that paper.
 */
export function classifyForensicTrack(
  paper: Pick<PaperItem, 'title' | 'abstractText' | 'journalName'>,
  pool: DailyPool,
): {
  trackId: ForensicTrackId
  trackLabel: string
  matchedKeyword: string
} {
  const titleLower = paper.title.toLowerCase()
  const abstractLower = (paper.abstractText ?? '').toLowerCase()
  const journalLower = paper.journalName.toLowerCase()

  let bestTrack = FORENSIC_TRACK_DEFINITIONS[FORENSIC_TRACK_DEFINITIONS.length - 1]
  let bestWeight = 0
  let bestKeyword =
    pool === 'th' ? bestTrack.defaultThKeyword : bestTrack.defaultEnKeyword

  for (const track of FORENSIC_TRACK_DEFINITIONS) {
    let trackWeight = 0
    let topRuleWeight = 0
    let topRuleKeyword =
      pool === 'th' ? track.defaultThKeyword : track.defaultEnKeyword

    for (const rule of track.rules) {
      const p = rule.pattern
      let ruleWeight = 0
      if (titleLower.includes(p)) {
        ruleWeight += 3
      }
      if (abstractLower.includes(p)) {
        ruleWeight += 1
      }
      if (journalLower.includes(p)) {
        ruleWeight += 0.5
      }
      if (ruleWeight > 0) {
        trackWeight += ruleWeight
        if (ruleWeight > topRuleWeight) {
          topRuleWeight = ruleWeight
          topRuleKeyword = pool === 'th' ? rule.thKeyword : rule.enKeyword
        }
      }
    }

    if (trackWeight > bestWeight) {
      bestWeight = trackWeight
      bestTrack = track
      bestKeyword = topRuleKeyword
    }
  }

  return {
    trackId: bestTrack.id,
    trackLabel: bestTrack.label,
    matchedKeyword: bestKeyword,
  }
}

/**
 * Generates a concise Thai highlight reason describing why the paper was selected.
 */
export function buildHighlightReason(
  paper: Pick<
    PaperItem,
    'scimagoMatch' | 'tciMatch' | 'resolvedUrl' | 'isOpenAccess' | 'type'
  >,
  breakdown: DailyScoreBreakdown,
  options: {
    pool: DailyPool
    isThaiAffiliatedBackfill?: boolean
    langBucket?: ThaiDailyLangBucket
  },
): string {
  const parts: string[] = []
  const isThaiJo = isThaiJoUrl(paper.resolvedUrl)
  const isReview = paper.type?.trim().toLowerCase() === 'review'

  if (options.langBucket === 'th-thaijo') {
    parts.push('ภาษาไทย')
    parts.push('ThaiJO')
    if (paper.tciMatch) {
      parts.push(paper.tciMatch.tier)
    } else if (isReview) {
      parts.push('Review')
    }
    return parts.slice(0, 3).join(' · ')
  }

  if (options.langBucket === 'th-other') {
    if (paper.scimagoMatch) {
      parts.push('งานวิจัยไทย')
      parts.push(paper.scimagoMatch.quartile)
      if (breakdown.velocity >= 15) {
        parts.push('อ้างอิงสูง')
      } else if (breakdown.recency >= 16) {
        parts.push('งานวิจัยใหม่')
      } else if (isReview) {
        parts.push('Review')
      }
      return parts.slice(0, 3).join(' · ')
    }
    if (paper.tciMatch) {
      parts.push('วารสารไทย')
      parts.push(paper.tciMatch.tier)
      if (breakdown.velocity >= 15) {
        parts.push('อ้างอิงสูง')
      } else if (isReview) {
        parts.push('Review')
      }
      return parts.slice(0, 3).join(' · ')
    }
    parts.push('งานวิจัยไทย')
    if (breakdown.velocity >= 12) {
      parts.push('อ้างอิงสูง')
    } else if (breakdown.recency >= 16) {
      parts.push('งานวิจัยใหม่')
    } else if (paper.isOpenAccess) {
      parts.push('Open Access')
    } else {
      parts.push('นิติวิทยาศาสตร์')
    }
    return parts.slice(0, 3).join(' · ')
  }

  if (options.isThaiAffiliatedBackfill) {
    parts.push('นักวิจัยไทย')
  }

  if (options.pool === 'th' && paper.tciMatch) {
    parts.push(paper.tciMatch.tier)
  } else if (paper.scimagoMatch) {
    parts.push(paper.scimagoMatch.quartile)
  }

  if (options.pool === 'th' && isThaiJo && !options.isThaiAffiliatedBackfill) {
    parts.push('บทความ ThaiJO')
  } else if (isReview) {
    parts.push('Review')
  }

  if (parts.length < 2) {
    if (breakdown.velocity >= 18 && breakdown.recency >= 12) {
      parts.push('อ้างอิงไวในงานใหม่')
    } else if (breakdown.velocity >= 15) {
      parts.push('อ้างอิงสูง')
    } else if (breakdown.recency >= 16) {
      parts.push('งานวิจัยใหม่')
    } else if (paper.isOpenAccess) {
      parts.push('Open Access')
    }
  }

  if (parts.length < 2 && paper.isOpenAccess && !parts.includes('Open Access')) {
    parts.push('Open Access')
  }

  if (parts.length === 0) {
    parts.push(options.pool === 'th' ? 'งานวิจัยนิติวิทยาศาสตร์ไทย' : 'คัดสรรนิติวิทยาศาสตร์')
  }

  return parts.slice(0, 3).join(' · ')
}

function mapWorkToDailyPick(
  work: OpenAlexWork,
  options: {
    pool: DailyPool
    currentYear: number
    scimagoIndex: Map<string, ScimagoJournal>
    tciIndex: Map<string, TciJournal>
    isThaiAffiliatedBackfill?: boolean
    langBucket?: ThaiDailyLangBucket
  },
): DailyPick {
  const authors = (work.authorships ?? [])
    .map((a) => a.author?.display_name?.trim() ?? '')
    .filter(Boolean)

  const source = work.primary_location?.source
  const rawIssns = source?.issn ?? []
  const issnL = source?.issn_l ?? null
  const normalizedIssns = rawIssns
    .map((v) => normalizeIssn(v))
    .filter((v): v is string => v !== null)

  const scimagoMatch = matchScimagoJournal(rawIssns, issnL, options.scimagoIndex)
  const tciMatch = matchTciJournal(rawIssns, issnL, options.tciIndex)

  const title = (work.title || work.display_name || '').trim()
  const journalName =
    source?.display_name?.trim() ||
    scimagoMatch?.title ||
    tciMatch?.title ||
    'ไม่ระบุชื่อวารสาร'

  const resolvedUrl = resolvePaperUrl(
    work.doi,
    work.primary_location?.landing_page_url ?? work.open_access?.oa_url,
  )
  const abstractText = reconstructAbstract(work.abstract_inverted_index)
  const publicationYear = work.publication_year ?? null
  const publicationDate =
    work.publication_date?.trim() ||
    (publicationYear !== null ? `${publicationYear}-01-01` : null)
  const citedByCount = typeof work.cited_by_count === 'number' ? work.cited_by_count : 0
  const isOpenAccess = Boolean(work.open_access?.is_oa)
  const type = work.type?.trim().toLowerCase() ?? null

  const breakdown = scorePaperForDailyPick({
    pool: options.pool,
    currentYear: options.currentYear,
    publicationYear,
    citedByCount,
    scimagoMatch,
    tciMatch,
    resolvedUrl,
    abstractText,
    isOpenAccess,
    type,
  })

  const classification = classifyForensicTrack(
    { title, abstractText, journalName },
    options.pool,
  )

  const highlightReason = buildHighlightReason(
    { scimagoMatch, tciMatch, resolvedUrl, isOpenAccess, type },
    breakdown,
    {
      pool: options.pool,
      isThaiAffiliatedBackfill: options.isThaiAffiliatedBackfill,
      langBucket: options.langBucket,
    },
  )

  return {
    id: work.id.trim(),
    title,
    authors,
    publicationYear,
    publicationDate,
    journalName,
    issns: normalizedIssns,
    issnL: normalizeIssn(issnL),
    citedByCount,
    isOpenAccess,
    doi: work.doi ?? null,
    resolvedUrl,
    abstractText,
    scimagoMatch,
    tciMatch,
    type,
    biblio: work.biblio
      ? {
          volume: work.biblio.volume ?? null,
          issue: work.biblio.issue ?? null,
          firstPage: work.biblio.first_page ?? null,
          lastPage: work.biblio.last_page ?? null,
        }
      : undefined,
    interestScore: breakdown.total,
    highlightReason,
    matchedKeyword: classification.matchedKeyword,
    trackId: classification.trackId,
    trackLabel: classification.trackLabel,
    ...(options.langBucket ? { langBucket: options.langBucket } : {}),
    ...(options.isThaiAffiliatedBackfill ? { isThaiAffiliatedBackfill: true } : {}),
  }
}

export function compareDailyPicks(a: DailyPick, b: DailyPick): number {
  if (b.interestScore !== a.interestScore) {
    return b.interestScore - a.interestScore
  }
  const dateA = a.publicationDate ?? ''
  const dateB = b.publicationDate ?? ''
  if (dateB !== dateA) {
    return dateB.localeCompare(dateA)
  }
  if (b.citedByCount !== a.citedByCount) {
    return b.citedByCount - a.citedByCount
  }
  return a.id.localeCompare(b.id)
}

/**
 * Filters eligible & forensic-relevant works, scores them, deduplicates strictly by
 * OpenAlex work ID, normalized DOI, normalized URL, and normalized title (retaining the
 * highest-ranked entry), and returns a strictly sorted array.
 */
export function rankDailyCandidates(
  works: OpenAlexWork[],
  options: {
    pool: DailyPool
    currentYear: number
    scimagoIndex: Map<string, ScimagoJournal>
    tciIndex: Map<string, TciJournal>
    isThaiAffiliatedBackfill?: boolean
    langBucket?: ThaiDailyLangBucket
    requireThaiTitle?: boolean
    excludeIds?: Set<string>
    excludeDois?: Set<string>
    excludeUrls?: Set<string>
    excludeTitles?: Set<string>
  },
): DailyPick[] {
  const scored: DailyPick[] = []

  for (const work of works) {
    if (!isEligibleDailyWork(work)) {
      continue
    }
    if (!isForensicRelevant(work, options.scimagoIndex)) {
      continue
    }
    const rawTitle = (work.title || work.display_name || '').trim()
    if (options.requireThaiTitle && !hasThaiScript(rawTitle)) {
      continue
    }

    const idKey = work.id.trim().toLowerCase()
    const doiKey = normalizeDoi(work.doi)
    const resolvedUrl = resolvePaperUrl(
      work.doi,
      work.primary_location?.landing_page_url ?? work.open_access?.oa_url,
    )
    const urlKey = normalizeUrlForDedup(resolvedUrl)
    const titleKey = normalizeTitleForDedup(rawTitle)

    if (options.excludeIds?.has(idKey)) {
      continue
    }
    if (doiKey && options.excludeDois?.has(doiKey)) {
      continue
    }
    if (urlKey && options.excludeUrls?.has(urlKey)) {
      continue
    }
    if (titleKey && options.excludeTitles?.has(titleKey)) {
      continue
    }

    scored.push(mapWorkToDailyPick(work, options))
  }

  // Sort strictly first so deduplication deterministically retains the best-scoring copy
  scored.sort(compareDailyPicks)

  const seenIds = new Set<string>()
  const seenDois = new Set<string>()
  const seenUrls = new Set<string>()
  const seenTitles = new Set<string>()
  const deduped: DailyPick[] = []

  for (const pick of scored) {
    const idKey = pick.id.trim().toLowerCase()
    const doiKey = normalizeDoi(pick.doi)
    const urlKey = normalizeUrlForDedup(pick.resolvedUrl)
    const titleKey = normalizeTitleForDedup(pick.title)

    if (seenIds.has(idKey)) {
      continue
    }
    if (doiKey && seenDois.has(doiKey)) {
      continue
    }
    if (urlKey && seenUrls.has(urlKey)) {
      continue
    }
    if (titleKey && seenTitles.has(titleKey)) {
      continue
    }

    seenIds.add(idKey)
    if (doiKey) {
      seenDois.add(doiKey)
    }
    if (urlKey) {
      seenUrls.add(urlKey)
    }
    if (titleKey) {
      seenTitles.add(titleKey)
    }
    deduped.push(pick)
  }

  return deduped
}

/**
 * Builds a topic-diverse ranked queue by interleaving top-scoring papers across distinct
 * Forensic Lab tracks in round-robin waves (ordered by highest-scoring paper per wave).
 */
function buildTopicDiverseQueue(rankedPool: DailyPick[]): DailyPick[] {
  const buckets = new Map<ForensicTrackId, DailyPick[]>()
  for (const trackId of TRACK_ORDER) {
    buckets.set(trackId, [])
  }
  for (const pick of rankedPool) {
    const bucket = buckets.get(pick.trackId)
    if (bucket) {
      bucket.push(pick)
    }
  }

  const diverseQueue: DailyPick[] = []
  let hasRemaining = true

  while (hasRemaining) {
    hasRemaining = false
    const wave: DailyPick[] = []
    for (const trackId of TRACK_ORDER) {
      const bucket = buckets.get(trackId)
      if (bucket && bucket.length > 0) {
        const next = bucket.shift()
        if (next) {
          wave.push(next)
        }
        if (bucket.length > 0) {
          hasRemaining = true
        }
      }
    }
    wave.sort(compareDailyPicks)
    diverseQueue.push(...wave)
  }

  return diverseQueue
}

function selectRotatedCohort(
  ranked: DailyPick[],
  dateISO: string,
  count: number,
  maxPoolSize: number,
): DailyPick[] {
  if (count <= 0 || ranked.length === 0) {
    return []
  }
  if (ranked.length <= count) {
    return [...ranked].sort(compareDailyPicks)
  }

  // Quality floor relative to the #count-th highest paper prevents low-scoring tail
  // papers from entering the rotation pool while keeping all genuinely strong picks.
  const thresholdReference = ranked[count - 1].interestScore
  const qualityFloor = Math.max(
    thresholdReference - 25,
    Math.round(thresholdReference * 0.65),
  )

  const topPool = ranked
    .filter((pick, idx) => idx < count || pick.interestScore >= qualityFloor)
    .slice(0, Math.max(count, maxPoolSize))

  if (topPool.length <= count) {
    return [...topPool].sort(compareDailyPicks)
  }

  const diverseQueue = buildTopicDiverseQueue(topPool)
  const poolSize = diverseQueue.length
  const dayIndex = computeDayIndex(dateISO)
  const step = Math.min(count, poolSize - 1)
  const rawOffset = (dayIndex * step) % poolSize
  const startIndex = rawOffset < 0 ? rawOffset + poolSize : rawOffset

  const selected: DailyPick[] = []
  for (let i = 0; i < count; i += 1) {
    selected.push(diverseQueue[(startIndex + i) % poolSize])
  }

  return selected.sort(compareDailyPicks)
}

/**
 * Selects today's deterministic, non-random curated picks for a given Bangkok date (`YYYY-MM-DD`).
 * For the Thai pool (`pool: 'th'`), automatically backfills remaining slots up to `count`
 * using top-scored Thai-affiliated forensic papers tagged with `นักวิจัยไทย`.
 */
export function selectDailyCuratedPicks(
  works: OpenAlexWork[],
  options: SelectDailyPicksOptions,
): DailyPick[] {
  const count = options.count ?? 5
  const maxPoolSize = options.maxPoolSize ?? 25
  const currentYear = extractYearFromDateISO(options.dateISO)

  const primaryRanked = rankDailyCandidates(works, {
    pool: options.pool,
    currentYear,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
  })

  const primarySelected = selectRotatedCohort(
    primaryRanked,
    options.dateISO,
    count,
    maxPoolSize,
  )

  if (
    options.pool !== 'th' ||
    primarySelected.length >= count ||
    !options.backfillWorks ||
    options.backfillWorks.length === 0
  ) {
    return primarySelected
  }

  const excludeIds = new Set<string>(
    primarySelected.map((p) => p.id.trim().toLowerCase()),
  )
  const excludeDois = new Set<string>()
  const excludeUrls = new Set<string>()
  const excludeTitles = new Set<string>()
  for (const p of primarySelected) {
    const normDoi = normalizeDoi(p.doi)
    if (normDoi) {
      excludeDois.add(normDoi)
    }
    const normUrl = normalizeUrlForDedup(p.resolvedUrl)
    if (normUrl) {
      excludeUrls.add(normUrl)
    }
    const normTitle = normalizeTitleForDedup(p.title)
    if (normTitle) {
      excludeTitles.add(normTitle)
    }
  }

  const backfillRanked = rankDailyCandidates(options.backfillWorks, {
    pool: 'th',
    currentYear,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
    isThaiAffiliatedBackfill: true,
    excludeIds,
    excludeDois,
    excludeUrls,
    excludeTitles,
  })

  const remaining = count - primarySelected.length
  const backfillSelected = selectRotatedCohort(
    backfillRanked,
    options.dateISO,
    remaining,
    maxPoolSize,
  )

  return [...primarySelected, ...backfillSelected]
}

export interface SelectThaiDailyPicksOptions {
  dateISO: string
  scimagoIndex: Map<string, ScimagoJournal>
  tciIndex: Map<string, TciJournal>
  thaijoLiveWorks?: OpenAlexWork[]
  thaijoCuratedPool: OpenAlexWork[]
  otherThaiLiveWorks?: OpenAlexWork[]
  otherThaiFallbackPool?: OpenAlexWork[]
  thaijoCount?: number
  otherCount?: number
  maxPoolSize?: number
}

/**
 * Selects the exact 3+2 Thai Daily Curated Picks composition deterministically by Bangkok date:
 *   - First 3 slots (`langBucket: 'th-thaijo'`): Thai-script forensic papers from ThaiJO / TCI
 *     (merging live OpenAlex Thai-script hits with the live-verified ThaiJO database).
 *   - Next 2 slots (`langBucket: 'th-other'`): Other interesting forensic-relevant Thai papers
 *     (prioritizing live OpenAlex TH forensic hits, falling back to verified Thai-authored
 *     forensic papers only if live returns < 2).
 */
export function selectThaiDailyPicks(options: SelectThaiDailyPicksOptions): DailyPick[] {
  const thaijoCount = options.thaijoCount ?? 3
  const otherCount = options.otherCount ?? 2
  const maxPoolSize = options.maxPoolSize ?? 25
  const currentYear = extractYearFromDateISO(options.dateISO)

  // 1. First 3 Slots: Thai-language ThaiJO forensic papers (strictly Thai-script title + forensic relevant)
  const mergedThaijoCandidates: OpenAlexWork[] = [
    ...(options.thaijoLiveWorks ?? []),
    ...options.thaijoCuratedPool,
  ]

  const rankedThaijo = rankDailyCandidates(mergedThaijoCandidates, {
    pool: 'th',
    currentYear,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
    langBucket: 'th-thaijo',
    requireThaiTitle: true,
  })

  const selectedThaijo = selectRotatedCohort(
    rankedThaijo,
    options.dateISO,
    thaijoCount,
    maxPoolSize,
  )

  // Build strict exclusion sets so slots 4-5 never duplicate slots 1-3
  const excludeIds = new Set<string>()
  const excludeDois = new Set<string>()
  const excludeUrls = new Set<string>()
  const excludeTitles = new Set<string>()

  const recordExcluded = (pick: DailyPick) => {
    excludeIds.add(pick.id.trim().toLowerCase())
    const normDoi = normalizeDoi(pick.doi)
    if (normDoi) {
      excludeDois.add(normDoi)
    }
    const normUrl = normalizeUrlForDedup(pick.resolvedUrl)
    if (normUrl) {
      excludeUrls.add(normUrl)
    }
    const normTitle = normalizeTitleForDedup(pick.title)
    if (normTitle) {
      excludeTitles.add(normTitle)
    }
  }

  for (const pick of selectedThaijo) {
    recordExcluded(pick)
  }

  // 2. Next 2 Slots: Other interesting Thai forensic papers (live first, verified fallback only if < 2)
  const rankedOtherLive = rankDailyCandidates(options.otherThaiLiveWorks ?? [], {
    pool: 'th',
    currentYear,
    scimagoIndex: options.scimagoIndex,
    tciIndex: options.tciIndex,
    langBucket: 'th-other',
    excludeIds,
    excludeDois,
    excludeUrls,
    excludeTitles,
  })

  let selectedOther: DailyPick[] = []
  if (rankedOtherLive.length >= otherCount) {
    selectedOther = selectRotatedCohort(
      rankedOtherLive,
      options.dateISO,
      otherCount,
      maxPoolSize,
    )
  } else {
    selectedOther = [...rankedOtherLive]
    for (const pick of selectedOther) {
      recordExcluded(pick)
    }
    const remainingOther = otherCount - selectedOther.length
    if (remainingOther > 0 && options.otherThaiFallbackPool?.length) {
      const rankedOtherFallback = rankDailyCandidates(options.otherThaiFallbackPool, {
        pool: 'th',
        currentYear,
        scimagoIndex: options.scimagoIndex,
        tciIndex: options.tciIndex,
        langBucket: 'th-other',
        excludeIds,
        excludeDois,
        excludeUrls,
        excludeTitles,
      })
      const rotatedFallback = selectRotatedCohort(
        rankedOtherFallback,
        options.dateISO,
        remainingOther,
        maxPoolSize,
      )
      selectedOther = [...selectedOther, ...rotatedFallback]
    }
  }

  return [...selectedThaijo, ...selectedOther]
}

export const MAX_DAILY_PICKS_BOOLEAN_OPERATORS = 3
export const THAIJO_DAILY_ISSNS = [
  '2408-2430',
  '3057-1286',
  '0857-264X',
  '2985-2595',
  '0125-152X',
  '2730-2008',
] as const

/**
 * Counts boolean operators (`OR`/`AND`/`NOT`) in an OpenAlex `search=` expression.
 * OpenAlex rate-limits search-cluster queries with > 5 boolean operators; Daily Picks
 * enforces <= 3 (in fact, all upstream queries now use 0 boolean operators).
 */
export function countSearchBooleanOperators(search: string | null | undefined): number {
  if (!search || typeof search !== 'string') {
    return 0
  }
  const matches = search.match(/\b(?:OR|AND|NOT)\b/gi)
  return matches ? matches.length : 0
}

/**
 * Shared OpenAlex query builders for the Daily Curated Picks candidate pools
 * (used by both the Cloudflare Pages Function and localhost-only vite-preview fallback).
 * ALL query builders use 0 boolean operators (zero 429 search-cluster risk).
 */
export function buildEnDailyPicksQueryParams(
  currentYear: number,
  scimagoDataset: ScimagoDataset | null,
): URLSearchParams {
  const params = new URLSearchParams()
  const fromYear = Math.max(1900, currentYear - 5)
  const forensicIssns = collectForensicFilterIssns(
    scimagoDataset,
    new Set<Quartile>(['Q1', 'Q2', 'Q3', 'Q4']),
    32,
  )

  const filters = [
    'type:article|review',
    'is_retracted:false',
    `from_publication_date:${fromYear}-01-01`,
  ]
  if (forensicIssns.length > 0) {
    // Filter-only by the 32 core forensic journal issn_l values (0 boolean operators; avoids search cluster)
    filters.unshift(`primary_location.source.issn:${forensicIssns.join('|')}`)
  } else {
    // Single-term fallback only when SCImago dataset is absent (0 boolean operators)
    params.set('search', 'forensic')
  }

  params.set('filter', filters.join(','))
  params.set('sort', 'cited_by_count:desc')
  params.set('per-page', '50')
  params.set('select', DAILY_PICKS_OPENALEX_SELECT)
  return params
}

/**
 * Live OpenAlex ThaiJO query filtered directly by Thailand forensic / medical-science /
 * toxicology / justice ThaiJO ISSNs (NO `search=` parameter -> 0 boolean operators).
 */
export function buildThThaijoDailyPicksQueryParams(): URLSearchParams {
  const params = new URLSearchParams()
  params.set(
    'filter',
    [
      `primary_location.source.issn:${THAIJO_DAILY_ISSNS.join('|')}`,
      'type:article|review',
      'is_retracted:false',
      'from_publication_date:2018-01-01',
    ].join(','),
  )
  params.set('sort', 'publication_date:desc')
  params.set('per-page', '50')
  params.set('select', DAILY_PICKS_OPENALEX_SELECT)
  return params
}

/**
 * Live OpenAlex Thai forensic query for the 2 "other interesting Thai forensic" slots.
 * Uses single-term `search=forensic` (0 boolean operators -> zero search-cluster 429 risk).
 */
export function buildThOtherForensicDailyPicksQueryParams(): URLSearchParams {
  const params = new URLSearchParams()
  params.set('search', 'forensic')
  params.set(
    'filter',
    [
      'authorships.institutions.country_code:TH',
      'type:article|review',
      'is_retracted:false',
      'from_publication_date:2020-01-01',
    ].join(','),
  )
  params.set('sort', 'cited_by_count:desc')
  params.set('per-page', '50')
  params.set('select', DAILY_PICKS_OPENALEX_SELECT)
  return params
}

export function buildThJournalDailyPicksQueryParams(): URLSearchParams {
  return buildThThaijoDailyPicksQueryParams()
}

export function buildThBackfillDailyPicksQueryParams(): URLSearchParams {
  return buildThOtherForensicDailyPicksQueryParams()
}
