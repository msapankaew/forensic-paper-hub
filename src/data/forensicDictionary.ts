import {
  extractLastTypingFragment,
  isTermPresentInQuery,
} from '../utils/keywords'

export interface ForensicDictionaryEntry {
  term: string
  lang: 'en' | 'th'
  category: string
  bilingualHint?: string
  related: string[]
}

export interface KeywordBankGroup {
  id: string
  title: string
  keywords: string[]
}

export const EN_STARTER_CHIPS: string[] = [
  'shedder status',
  'touch DNA',
  'latent DNA',
  'Diamond Dye',
  'direct PCR',
  'DNA transfer',
]

export const TH_STARTER_CHIPS: string[] = [
  'ดีเอ็นเอสัมผัส',
  'ดีเอ็นเอแฝง',
  'รอยลายนิ้วมือแฝง',
  'นิติพันธุศาสตร์',
  'Touch DNA',
]

export const EN_EXAMPLE_COMBOS: Array<{ label: string; query: string }> = [
  { label: 'shedder status fingermark', query: 'shedder status fingermark' },
  { label: '"latent DNA" "Diamond Dye"', query: '"latent DNA" "Diamond Dye"' },
  { label: '"touch DNA" "direct PCR"', query: '"touch DNA" "direct PCR"' },
]

export const TH_EXAMPLE_COMBOS: Array<{ label: string; query: string }> = [
  { label: 'ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง', query: 'ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง' },
  { label: 'ดีเอ็นเอแฝง "Touch DNA"', query: 'ดีเอ็นเอแฝง "Touch DNA"' },
  { label: 'นิติวิทยาศาสตร์ STR', query: 'นิติวิทยาศาสตร์ STR' },
]

export const EN_KEYWORD_BANK_GROUPS: KeywordBankGroup[] = [
  {
    id: 'en-bank-1',
    title: '1. Shedder Status & Deposition',
    keywords: ['shedder status', 'shedder propensity', 'DNA shedding', 'cellular deposition', 'epithelial cells', 'hand washing'],
  },
  {
    id: 'en-bank-2',
    title: '2. Latent / Touch DNA Visualization',
    keywords: ['latent DNA', 'touch DNA', 'trace DNA', 'Diamond Dye', 'fluorescent dye', 'nucleic acid dye', 'staining'],
  },
  {
    id: 'en-bank-3',
    title: '3. Sample Collection & Evidence',
    keywords: ['double swab', 'tape-lift', 'adhesive tape', 'fingermark', 'fingerprint', 'lip-print', 'swabbing'],
  },
  {
    id: 'en-bank-4',
    title: '4. Direct PCR & DNA Extraction',
    keywords: ['direct PCR', 'DNA extraction', 'low template DNA', 'minimum cells', 'STR profiling', 'qPCR', 'Y-STR'],
  },
  {
    id: 'en-bank-5',
    title: '5. DNA Transfer & Persistence',
    keywords: ['DNA transfer', 'secondary transfer', 'DNA persistence', 'DNA prevalence', 'activity level', 'background DNA'],
  },
  {
    id: 'en-bank-6',
    title: '6. MPS, Phenotyping & Wildlife DNA',
    keywords: ['massively parallel sequencing', 'forensic DNA phenotyping', 'ancestry informative SNP', 'wildlife forensic', 'mtDNA', 'species identification'],
  },
  {
    id: 'en-bank-substrates',
    title: 'Substrates & Surfaces (พื้นผิว / วัตถุพยาน)',
    keywords: ['glass', 'plastic', 'cotton', 'fabric', 'metal', 'paper', 'skin', 'post-blast', 'illicit drugs', 'cartridge case'],
  },
]

export const TH_KEYWORD_BANK_GROUPS: KeywordBankGroup[] = [
  {
    id: 'th-bank-1',
    title: '1. Shedder Status & ดีเอ็นเอสัมผัส',
    keywords: ['ดีเอ็นเอสัมผัส', 'การหลุดลอกของเซลล์', 'เซลล์เยื่อบุผิว', 'Shedder', 'Touch DNA'],
  },
  {
    id: 'th-bank-2',
    title: '2. สารพันธุกรรมแฝง & สีย้อมเรืองแสง',
    keywords: ['สารพันธุกรรมแฝง', 'ดีเอ็นเอแฝง', 'สีย้อมเรืองแสง', 'ดีเอ็นเอปริมาณน้อย', 'Latent DNA', 'Trace DNA'],
  },
  {
    id: 'th-bank-3',
    title: '3. การเก็บตัวอย่าง & วัตถุพยานชีวภาพ',
    keywords: ['รอยลายนิ้วมือแฝง', 'การเก็บตัวอย่างดีเอ็นเอ', 'วัตถุพยานชีวภาพ', 'คราบชีวภาพ', 'Double swab', 'Tape-lift'],
  },
  {
    id: 'th-bank-4',
    title: '4. การสกัดดีเอ็นเอ & Direct PCR / STR',
    keywords: ['การสกัดดีเอ็นเอ', 'การเพิ่มปริมาณดีเอ็นเอ', 'นิติพันธุศาสตร์', 'การตรวจพิสูจน์บุคคล', 'Direct PCR', 'STR'],
  },
  {
    id: 'th-bank-5',
    title: '5. การถ่ายทอด & การปนเปื้อนดีเอ็นเอ',
    keywords: ['การถ่ายทอดดีเอ็นเอ', 'การปนเปื้อนดีเอ็นเอ', 'การคงอยู่ของดีเอ็นเอ', 'DNA transfer', 'Secondary transfer'],
  },
  {
    id: 'th-bank-6',
    title: '6. นิติวิทยาศาสตร์สัตว์ป่า & ชนิดพันธุ์',
    keywords: ['นิติวิทยาศาสตร์สัตว์ป่า', 'การจำแนกชนิดสัตว์', 'ความหลากหลายทางพันธุกรรม', 'นิติวิทยาศาสตร์', 'Wildlife forensic', 'SNP'],
  },
]

/**
 * Curated offline bilingual dictionary (~90 forensic science / DNA / shedder terms).
 * Powers instant zero-API auto-suggest and contextual smart-pair chips.
 */
export const FORENSIC_DICTIONARY: ForensicDictionaryEntry[] = [
  // Shedder & Deposition (EN)
  { term: 'shedder status', lang: 'en', category: 'Shedder', bilingualHint: 'สถานะการหลุดลอกของเซลล์', related: ['touch DNA', 'fingermark', 'DNA persistence', 'hand washing'] },
  { term: 'shedder propensity', lang: 'en', category: 'Shedder', bilingualHint: 'แนวโน้มการหลุดลอกเซลล์', related: ['shedder status', 'touch DNA', 'cellular deposition'] },
  { term: 'DNA shedding', lang: 'en', category: 'Shedder', bilingualHint: 'การหลุดลอกดีเอ็นเอ', related: ['shedder status', 'trace DNA', 'fingermark'] },
  { term: 'cellular deposition', lang: 'en', category: 'Shedder', bilingualHint: 'การสะสมของเซลล์', related: ['Diamond Dye', 'latent DNA', 'epithelial cells'] },
  { term: 'epithelial cells', lang: 'en', category: 'Shedder', bilingualHint: 'เซลล์เยื่อบุผิว', related: ['touch DNA', 'Diamond Dye', 'direct PCR'] },
  { term: 'cell-free DNA', lang: 'en', category: 'Shedder', bilingualHint: 'ดีเอ็นเออิสระนอกเซลล์', related: ['touch DNA', 'sweat', 'shedder status'] },
  { term: 'hand washing', lang: 'en', category: 'Shedder', bilingualHint: 'การล้างมือ', related: ['shedder status', 'touch DNA', 'DNA transfer'] },
  { term: 'sebaceous', lang: 'en', category: 'Shedder', bilingualHint: 'ไขมันผิวหนัง', related: ['fingermark', 'latent DNA', 'shedder status'] },
  { term: 'sweat', lang: 'en', category: 'Shedder', bilingualHint: 'เหงื่อ', related: ['cell-free DNA', 'touch DNA', 'fingermark'] },
  { term: 'corneocyte', lang: 'en', category: 'Shedder', bilingualHint: 'เซลล์ผิวชั้นนอก', related: ['epithelial cells', 'Diamond Dye', 'touch DNA'] },

  // Touch / Latent / Visualization (EN)
  { term: 'touch DNA', lang: 'en', category: 'Touch DNA', bilingualHint: 'ดีเอ็นเอสัมผัส', related: ['shedder status', 'direct PCR', 'double swab', 'fingermark'] },
  { term: 'trace DNA', lang: 'en', category: 'Touch DNA', bilingualHint: 'ดีเอ็นเอปริมาณน้อย', related: ['DNA transfer', 'DNA persistence', 'STR profiling', 'low template DNA'] },
  { term: 'latent DNA', lang: 'en', category: 'Visualization', bilingualHint: 'สารพันธุกรรมแฝง', related: ['Diamond Dye', 'fluorescent dye', 'fingermark', 'direct PCR'] },
  { term: 'Diamond Dye', lang: 'en', category: 'Visualization', bilingualHint: 'สีย้อมเรืองแสง Diamond Dye', related: ['latent DNA', 'touch DNA', 'direct PCR', 'fingermark'] },
  { term: 'Diamond Nucleic Acid Dye', lang: 'en', category: 'Visualization', bilingualHint: 'สีย้อมกรดนิวคลีอิก', related: ['latent DNA', 'direct PCR', 'cellular deposition'] },
  { term: 'fluorescent dye', lang: 'en', category: 'Visualization', bilingualHint: 'สีย้อมเรืองแสง', related: ['latent DNA', 'staining', 'Diamond Dye', 'touch DNA'] },
  { term: 'nucleic acid dye', lang: 'en', category: 'Visualization', bilingualHint: 'สีย้อมกรดนิวคลีอิก', related: ['Diamond Dye', 'latent DNA', 'staining'] },
  { term: 'SYBR Green', lang: 'en', category: 'Visualization', bilingualHint: 'สีย้อมเรืองแสง SYBR', related: ['fluorescent dye', 'latent DNA', 'qPCR'] },
  { term: 'staining', lang: 'en', category: 'Visualization', bilingualHint: 'การย้อมสี', related: ['Diamond Dye', 'latent DNA', 'fingermark'] },
  { term: 'visualization', lang: 'en', category: 'Visualization', bilingualHint: 'การตรวจเห็นภาพ', related: ['latent DNA', 'fluorescent dye', 'fingermark'] },

  // Collection & Evidence (EN)
  { term: 'fingermark', lang: 'en', category: 'Collection', bilingualHint: 'รอยลายนิ้วมือแฝง', related: ['touch DNA', 'shedder status', 'Diamond Dye', 'glass'] },
  { term: 'fingerprint', lang: 'en', category: 'Collection', bilingualHint: 'ลายนิ้วมือ', related: ['touch DNA', 'latent DNA', 'cyanoacrylate'] },
  { term: 'double swab', lang: 'en', category: 'Collection', bilingualHint: 'การเก็บตัวอย่างแบบ Double swab', related: ['touch DNA', 'cotton swab', 'tape-lift', 'DNA recovery'] },
  { term: 'cotton swab', lang: 'en', category: 'Collection', bilingualHint: 'ก้านสำลีเก็บตัวอย่าง', related: ['double swab', 'nylon flocked swab', 'DNA extraction'] },
  { term: 'nylon flocked swab', lang: 'en', category: 'Collection', bilingualHint: 'ก้านไนลอนฟล็อก', related: ['double swab', 'touch DNA', 'DNA recovery'] },
  { term: 'tape-lift', lang: 'en', category: 'Collection', bilingualHint: 'การเก็บตัวอย่างด้วยเทปกาว', related: ['fabric', 'touch DNA', 'adhesive tape', 'double swab'] },
  { term: 'adhesive tape', lang: 'en', category: 'Collection', bilingualHint: 'เทปกาว', related: ['tape-lift', 'touch DNA', 'DNA extraction'] },
  { term: 'lip-print', lang: 'en', category: 'Collection', bilingualHint: 'รอยริมฝีปาก', related: ['touch DNA', 'swab', 'STR profiling'] },
  { term: 'DNA recovery', lang: 'en', category: 'Collection', bilingualHint: 'ประสิทธิภาพการเก็บกู้ดีเอ็นเอ', related: ['double swab', 'tape-lift', 'touch DNA', 'glass'] },
  { term: 'cyanoacrylate', lang: 'en', category: 'Collection', bilingualHint: 'การรมควันกาวช้าง', related: ['fingermark', 'latent DNA', 'STR profiling'] },
  { term: 'fingermark powder', lang: 'en', category: 'Collection', bilingualHint: 'ผงฝุ่นปัดลายนิ้วมือ', related: ['fingermark', 'touch DNA', 'STR profiling'] },

  // Substrates (EN)
  { term: 'glass', lang: 'en', category: 'Substrate', bilingualHint: 'กระจก / แก้ว', related: ['touch DNA', 'fingermark', 'double swab', 'Diamond Dye'] },
  { term: 'plastic', lang: 'en', category: 'Substrate', bilingualHint: 'พลาสติก', related: ['touch DNA', 'double swab', 'DNA persistence'] },
  { term: 'fabric', lang: 'en', category: 'Substrate', bilingualHint: 'ผ้า / สิ่งทอ', related: ['tape-lift', 'touch DNA', 'DNA persistence', 'cotton'] },
  { term: 'cotton', lang: 'en', category: 'Substrate', bilingualHint: 'ผ้าฝ้าย', related: ['fabric', 'tape-lift', 'touch DNA'] },
  { term: 'metal', lang: 'en', category: 'Substrate', bilingualHint: 'โลหะ', related: ['touch DNA', 'cartridge case', 'DNA inhibition'] },
  { term: 'paper', lang: 'en', category: 'Substrate', bilingualHint: 'กระดาษ', related: ['touch DNA', 'direct PCR', 'tape-lift'] },
  { term: 'skin', lang: 'en', category: 'Substrate', bilingualHint: 'ผิวหนัง', related: ['touch DNA', 'double swab', 'secondary transfer'] },
  { term: 'cartridge case', lang: 'en', category: 'Substrate', bilingualHint: 'ปลอกกระสุนปืน', related: ['metal', 'touch DNA', 'DNA recovery'] },
  { term: 'post-blast', lang: 'en', category: 'Substrate', bilingualHint: 'วัตถุพยานหลังการระเบิด', related: ['IED', 'touch DNA', 'STR profiling'] },
  { term: 'IED', lang: 'en', category: 'Substrate', bilingualHint: 'วัตถุระเบิดแสวงเครื่อง', related: ['post-blast', 'adhesive tape', 'touch DNA'] },
  { term: 'illicit drugs', lang: 'en', category: 'Substrate', bilingualHint: 'ยาเสพติด / ซองยาเสพติด', related: ['touch DNA', 'plastic', 'DNA recovery'] },

  // PCR, Extraction & STR (EN)
  { term: 'direct PCR', lang: 'en', category: 'PCR & STR', bilingualHint: 'Direct PCR ไม่ผ่านการสกัด', related: ['touch DNA', 'Diamond Dye', 'STR profiling', 'minimum cells'] },
  { term: 'DNA extraction', lang: 'en', category: 'PCR & STR', bilingualHint: 'การสกัดดีเอ็นเอ', related: ['touch DNA', 'qPCR', 'STR profiling', 'magnetic beads'] },
  { term: 'low template DNA', lang: 'en', category: 'PCR & STR', bilingualHint: 'ดีเอ็นเอต้นแบบปริมาณน้อย', related: ['trace DNA', 'STR profiling', 'drop-out', 'direct PCR'] },
  { term: 'minimum cells', lang: 'en', category: 'PCR & STR', bilingualHint: 'จำนวนเซลล์ขั้นต่ำ', related: ['direct PCR', 'Diamond Dye', 'STR profiling'] },
  { term: 'STR profiling', lang: 'en', category: 'PCR & STR', bilingualHint: 'การตรวจรูปแบบ STR', related: ['touch DNA', 'direct PCR', 'qPCR', 'DNA mixture'] },
  { term: 'STR', lang: 'en', category: 'PCR & STR', bilingualHint: 'Short Tandem Repeat', related: ['STR profiling', 'Y-STR', 'touch DNA', 'forensic'] },
  { term: 'Y-STR', lang: 'en', category: 'PCR & STR', bilingualHint: 'ดีเอ็นเอโครโมโซม Y', related: ['STR profiling', 'male DNA', 'DNA mixture'] },
  { term: 'qPCR', lang: 'en', category: 'PCR & STR', bilingualHint: 'การวัดปริมาณดีเอ็นเอ', related: ['DNA quantification', 'DNA extraction', 'STR profiling'] },
  { term: 'DNA quantification', lang: 'en', category: 'PCR & STR', bilingualHint: 'การหาปริมาณดีเอ็นเอ', related: ['qPCR', 'touch DNA', 'degradation'] },
  { term: 'DNA mixture', lang: 'en', category: 'PCR & STR', bilingualHint: 'ดีเอ็นเอผสมหลายบุคคล', related: ['STR profiling', 'probabilistic genotyping', 'trace DNA'] },
  { term: 'probabilistic genotyping', lang: 'en', category: 'PCR & STR', bilingualHint: 'การคำนวณความน่าจะเป็นจีโนไทป์', related: ['DNA mixture', 'STR profiling', 'activity level'] },
  { term: 'PCR inhibition', lang: 'en', category: 'PCR & STR', bilingualHint: 'การยับยั้งปฏิกิริยา PCR', related: ['DNA extraction', 'direct PCR', 'metal'] },

  // Transfer & Persistence (EN)
  { term: 'DNA transfer', lang: 'en', category: 'Transfer', bilingualHint: 'การถ่ายทอดดีเอ็นเอ', related: ['secondary transfer', 'DNA persistence', 'activity level', 'touch DNA'] },
  { term: 'secondary transfer', lang: 'en', category: 'Transfer', bilingualHint: 'การถ่ายทอดดีเอ็นเอแบบทุติยภูมิ', related: ['DNA transfer', 'touch DNA', 'activity level', 'skin'] },
  { term: 'DNA persistence', lang: 'en', category: 'Transfer', bilingualHint: 'การคงอยู่ของดีเอ็นเอ', related: ['DNA transfer', 'shedder status', 'fabric', 'trace DNA'] },
  { term: 'DNA prevalence', lang: 'en', category: 'Transfer', bilingualHint: 'ความชุกของดีเอ็นเอพื้นหลัง', related: ['background DNA', 'DNA transfer', 'activity level'] },
  { term: 'background DNA', lang: 'en', category: 'Transfer', bilingualHint: 'ดีเอ็นเอพื้นหลัง', related: ['DNA prevalence', 'DNA transfer', 'trace DNA'] },
  { term: 'activity level', lang: 'en', category: 'Transfer', bilingualHint: 'การประเมินระดับกิจกรรม', related: ['DNA transfer', 'secondary transfer', 'Bayesian network'] },
  { term: 'Bayesian network', lang: 'en', category: 'Transfer', bilingualHint: 'เครือข่ายเบย์เซียน', related: ['activity level', 'DNA transfer', 'likelihood ratio'] },
  { term: 'contamination', lang: 'en', category: 'Transfer', bilingualHint: 'การปนเปื้อนดีเอ็นเอ', related: ['trace DNA', 'DNA transfer', 'forensic'] },

  // MPS, Phenotyping, Wildlife & Toxicology (EN)
  { term: 'massively parallel sequencing', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'MPS / NGS', related: ['forensic DNA phenotyping', 'STR', 'SNP'] },
  { term: 'forensic DNA phenotyping', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'การทำนายลักษณะปรากฏจากดีเอ็นเอ', related: ['massively parallel sequencing', 'ancestry informative SNP', 'SNP'] },
  { term: 'ancestry informative SNP', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'SNP บ่งชี้เชื้อชาติ/บรรพบุรุษ', related: ['forensic DNA phenotyping', 'massively parallel sequencing'] },
  { term: 'wildlife forensic', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'นิติวิทยาศาสตร์สัตว์ป่า', related: ['species identification', 'mtDNA', 'DNA barcoding'] },
  { term: 'species identification', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'การจำแนกชนิดสัตว์', related: ['wildlife forensic', 'mtDNA', 'COI'] },
  { term: 'DNA barcoding', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'บาร์โค้ดดีเอ็นเอ', related: ['wildlife forensic', 'species identification', 'mtDNA'] },
  { term: 'mtDNA', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'ดีเอ็นเอไมโทคอนเดรีย', related: ['wildlife forensic', 'hair shaft', 'species identification'] },
  { term: 'SNP', lang: 'en', category: 'MPS & Wildlife', bilingualHint: 'Single Nucleotide Polymorphism', related: ['massively parallel sequencing', 'forensic DNA phenotyping', 'STR'] },
  { term: 'forensic toxicology', lang: 'en', category: 'Toxicology', bilingualHint: 'นิติพิษวิทยา', related: ['illicit drugs', 'LC-MS/MS', 'postmortem'] },
  { term: 'forensic', lang: 'en', category: 'General', bilingualHint: 'นิติวิทยาศาสตร์', related: ['touch DNA', 'STR', 'DNA transfer'] },

  // Thai Terms (TH)
  { term: 'ดีเอ็นเอสัมผัส', lang: 'th', category: 'ดีเอ็นเอสัมผัส', bilingualHint: 'touch DNA', related: ['Touch DNA', 'Shedder', 'รอยลายนิ้วมือแฝง', 'การเก็บตัวอย่างดีเอ็นเอ'] },
  { term: 'การหลุดลอกของเซลล์', lang: 'th', category: 'ดีเอ็นเอสัมผัส', bilingualHint: 'shedder status', related: ['ดีเอ็นเอสัมผัส', 'Shedder', 'เซลล์เยื่อบุผิว', 'Touch DNA'] },
  { term: 'เซลล์เยื่อบุผิว', lang: 'th', category: 'ดีเอ็นเอสัมผัส', bilingualHint: 'epithelial cells', related: ['ดีเอ็นเอสัมผัส', 'การหลุดลอกของเซลล์', 'สีย้อมเรืองแสง'] },
  { term: 'สารพันธุกรรมแฝง', lang: 'th', category: 'ดีเอ็นเอแฝง', bilingualHint: 'latent DNA', related: ['ดีเอ็นเอแฝง', 'สีย้อมเรืองแสง', 'Latent DNA', 'Touch DNA'] },
  { term: 'ดีเอ็นเอแฝง', lang: 'th', category: 'ดีเอ็นเอแฝง', bilingualHint: 'latent DNA / trace DNA', related: ['Touch DNA', 'สีย้อมเรืองแสง', 'รอยลายนิ้วมือแฝง', 'ดีเอ็นเอปริมาณน้อย'] },
  { term: 'สีย้อมเรืองแสง', lang: 'th', category: 'ดีเอ็นเอแฝง', bilingualHint: 'fluorescent dye / Diamond Dye', related: ['ดีเอ็นเอแฝง', 'สารพันธุกรรมแฝง', 'Diamond Dye'] },
  { term: 'ดีเอ็นเอปริมาณน้อย', lang: 'th', category: 'ดีเอ็นเอแฝง', bilingualHint: 'trace DNA / low template DNA', related: ['ดีเอ็นเอสัมผัส', 'Direct PCR', 'STR', 'Trace DNA'] },
  { term: 'รอยลายนิ้วมือแฝง', lang: 'th', category: 'วัตถุพยาน', bilingualHint: 'latent fingermark', related: ['ดีเอ็นเอสัมผัส', 'ดีเอ็นเอแฝง', 'การเก็บตัวอย่างดีเอ็นเอ', 'Touch DNA'] },
  { term: 'การเก็บตัวอย่างดีเอ็นเอ', lang: 'th', category: 'วัตถุพยาน', bilingualHint: 'DNA collection / swab', related: ['Double swab', 'Tape-lift', 'วัตถุพยานชีวภาพ', 'ดีเอ็นเอสัมผัส'] },
  { term: 'วัตถุพยานชีวภาพ', lang: 'th', category: 'วัตถุพยาน', bilingualHint: 'biological evidence', related: ['คราบชีวภาพ', 'การเก็บตัวอย่างดีเอ็นเอ', 'นิติพันธุศาสตร์'] },
  { term: 'คราบชีวภาพ', lang: 'th', category: 'วัตถุพยาน', bilingualHint: 'biological stain', related: ['วัตถุพยานชีวภาพ', 'การสกัดดีเอ็นเอ', 'การตรวจพิสูจน์บุคคล'] },
  { term: 'การสกัดดีเอ็นเอ', lang: 'th', category: 'PCR & STR', bilingualHint: 'DNA extraction', related: ['การเพิ่มปริมาณดีเอ็นเอ', 'Direct PCR', 'STR', 'นิติพันธุศาสตร์'] },
  { term: 'การเพิ่มปริมาณดีเอ็นเอ', lang: 'th', category: 'PCR & STR', bilingualHint: 'PCR amplification', related: ['การสกัดดีเอ็นเอ', 'Direct PCR', 'STR'] },
  { term: 'นิติพันธุศาสตร์', lang: 'th', category: 'PCR & STR', bilingualHint: 'forensic genetics', related: ['STR', 'การตรวจพิสูจน์บุคคล', 'นิติวิทยาศาสตร์', 'Touch DNA'] },
  { term: 'การตรวจพิสูจน์บุคคล', lang: 'th', category: 'PCR & STR', bilingualHint: 'human identification', related: ['นิติพันธุศาสตร์', 'STR', 'วัตถุพยานชีวภาพ'] },
  { term: 'การถ่ายทอดดีเอ็นเอ', lang: 'th', category: 'การถ่ายทอด', bilingualHint: 'DNA transfer', related: ['การปนเปื้อนดีเอ็นเอ', 'การคงอยู่ของดีเอ็นเอ', 'DNA transfer', 'Secondary transfer'] },
  { term: 'การปนเปื้อนดีเอ็นเอ', lang: 'th', category: 'การถ่ายทอด', bilingualHint: 'DNA contamination', related: ['การถ่ายทอดดีเอ็นเอ', 'ดีเอ็นเอปริมาณน้อย', 'นิติวิทยาศาสตร์'] },
  { term: 'การคงอยู่ของดีเอ็นเอ', lang: 'th', category: 'การถ่ายทอด', bilingualHint: 'DNA persistence', related: ['การถ่ายทอดดีเอ็นเอ', 'ดีเอ็นเอสัมผัส', 'DNA persistence'] },
  { term: 'นิติวิทยาศาสตร์สัตว์ป่า', lang: 'th', category: 'สัตว์ป่า', bilingualHint: 'wildlife forensic', related: ['การจำแนกชนิดสัตว์', 'ความหลากหลายทางพันธุกรรม', 'Wildlife forensic'] },
  { term: 'การจำแนกชนิดสัตว์', lang: 'th', category: 'สัตว์ป่า', bilingualHint: 'species identification', related: ['นิติวิทยาศาสตร์สัตว์ป่า', 'mtDNA', 'DNA barcoding'] },
  { term: 'ความหลากหลายทางพันธุกรรม', lang: 'th', category: 'สัตว์ป่า', bilingualHint: 'genetic diversity', related: ['นิติวิทยาศาสตร์สัตว์ป่า', 'STR', 'SNP'] },
  { term: 'นิติวิทยาศาสตร์', lang: 'th', category: 'ทั่วไป', bilingualHint: 'forensic science', related: ['STR', 'ดีเอ็นเอสัมผัส', 'นิติพันธุศาสตร์', 'วัตถุพยานชีวภาพ'] },
  { term: 'นิติเวชศาสตร์', lang: 'th', category: 'ทั่วไป', bilingualHint: 'forensic medicine', related: ['นิติวิทยาศาสตร์', 'นิติพิษวิทยา', 'การตรวจพิสูจน์บุคคล'] },
  { term: 'นิติพิษวิทยา', lang: 'th', category: 'พิษวิทยา', bilingualHint: 'forensic toxicology', related: ['นิติเวชศาสตร์', 'สารเสพติด', 'นิติวิทยาศาสตร์'] },
]

/**
 * Offline prefix + substring auto-suggest against the last word/fragment being typed (>= 2 chars).
 * Zero API calls, zero tokens. Excludes terms already present in the input string.
 */
export function searchDictionarySuggestions(
  rawInput: string,
  preferredLang: 'en' | 'th' | 'both' = 'both',
  limit = 6,
): ForensicDictionaryEntry[] {
  const { fragment, prefix, inQuote } = extractLastTypingFragment(rawInput)
  const query = fragment.trim().toLowerCase()

  if (query.length < 2) {
    return []
  }

  // Also check 2-word trailing phrase (e.g. "shedder st" -> "shedder status")
  let twoWordTail = ''
  const trimmedPrefix = prefix.trimEnd()
  if (!inQuote && trimmedPrefix) {
    const prevSpaceIdx = trimmedPrefix.lastIndexOf(' ')
    const prevWord = prevSpaceIdx === -1 ? trimmedPrefix : trimmedPrefix.slice(prevSpaceIdx + 1)
    if (prevWord && !prevWord.includes('"')) {
      twoWordTail = `${prevWord} ${query}`.toLowerCase()
    }
  }

  const scored: Array<{ entry: ForensicDictionaryEntry; score: number }> = []
  for (const entry of FORENSIC_DICTIONARY) {
    if (isTermPresentInQuery(rawInput, entry.term)) {
      continue
    }
    const termLower = entry.term.toLowerCase()
    const hintLower = (entry.bilingualHint ?? '').toLowerCase()

    let score = 0
    if (twoWordTail && termLower.startsWith(twoWordTail)) {
      score = 120
    } else if (termLower.startsWith(query)) {
      score = 100
    } else if (termLower.includes(query)) {
      score = 70
    } else if (hintLower.includes(query)) {
      score = 50
    } else {
      continue
    }

    if (preferredLang !== 'both' && entry.lang === preferredLang) {
      score += 15
    }

    scored.push({ entry, score })
  }

  scored.sort((a, b) => b.score - a.score || a.entry.term.localeCompare(b.entry.term))
  return scored.slice(0, limit).map((s) => s.entry)
}

/**
 * Returns up to `limit` contextual smart-pair suggestions ("ค้นเพิ่ม:")
 * based on forensic dictionary terms detected inside the free-text search input.
 */
export function getSmartPairSuggestions(
  rawQuery: string,
  preferredLang: 'en' | 'th',
  limit = 4,
): string[] {
  const trimmed = rawQuery.trim()
  if (trimmed.length < 2) {
    return []
  }

  const queryLower = trimmed.toLowerCase()
  const scores = new Map<string, { term: string; score: number }>()

  const isCandidatePresent = (term: string): boolean => {
    const clean = term.trim()
    if (!clean) {
      return true
    }
    if (/[\u0E00-\u0E7F]/.test(clean)) {
      return queryLower.includes(clean.toLowerCase())
    }
    return isTermPresentInQuery(trimmed, clean)
  }

  const addCandidate = (term: string, bonus: number) => {
    const key = term.trim().toLowerCase()
    if (!key || isCandidatePresent(term)) {
      return
    }
    const prev = scores.get(key)
    if (prev) {
      prev.score += bonus
    } else {
      scores.set(key, { term: term.trim(), score: bonus })
    }
  }

  for (const entry of FORENSIC_DICTIONARY) {
    const termLower = entry.term.toLowerCase()
    const isThaiTerm = /[\u0E00-\u0E7F]/.test(entry.term)
    const matchedDirect = isThaiTerm
      ? queryLower.includes(termLower)
      : isTermPresentInQuery(trimmed, entry.term)

    if (matchedDirect) {
      for (const rel of entry.related) {
        const isThaiRel = /[\u0E00-\u0E7F]/.test(rel)
        const langMatch =
          (preferredLang === 'th' && isThaiRel) || (preferredLang === 'en' && !isThaiRel)
        addCandidate(rel, 10 + (langMatch ? 3 : 1))
      }
    }
  }

  return Array.from(scores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.term)
}
