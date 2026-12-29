import type { FilterChip, ThaiTopicGroup, TopicPreset } from '../types/paper'

export const PRIVACY_BANNER_TEXT =
  'คำแนะนำด้านความปลอดภัย: กรุณาค้นหาด้วยคำศัพท์วิชาการทั่วไปเท่านั้น ห้ามกรอกข้อมูลคดี ชื่อบุคคล หรือรายละเอียดงานวิจัยที่ยังไม่ตีพิมพ์'

export const THAI_LIBRARY_NOTE =
  'หมายเหตุ: วิทยานิพนธ์ใน ThaiLIS และบทความบางรายการอาจต้องเข้าสู่ระบบด้วยสิทธิ์ห้องสมุดมหาวิทยาลัยเพื่อดาวน์โหลดฉบับเต็ม'

export const TOPIC_PRESETS: TopicPreset[] = [
  {
    id: 'shedder-status',
    number: 1,
    title: 'Shedder Status & Deposition',
    thaiSubtitle: 'สถานะการหลุดลอกของเซลล์และดีเอ็นเอสัมผัส',
    query:
      '("shedder status" OR "shedder propensity" OR "DNA shedding" OR "cellular deposition") AND ("touch DNA" OR "trace DNA" OR "forensic")',
  },
  {
    id: 'latent-visualization',
    number: 2,
    title: 'Latent / Touch DNA Visualization',
    thaiSubtitle: 'การย้อมสีเรืองแสงและตรวจหาสารพันธุกรรมแฝง',
    query:
      '("latent DNA" OR "touch DNA" OR "trace DNA") AND ("fluorescent dye" OR "nucleic acid dye" OR "Diamond Dye" OR "visualization" OR "visualisation" OR "staining")',
  },
  {
    id: 'sample-collection',
    number: 3,
    title: 'Sample Collection & Evidence',
    thaiSubtitle: 'การเก็บตัวอย่างวัตถุพยาน Swab / Tape-lift',
    query:
      '("touch DNA" OR "trace DNA" OR "latent DNA") AND ("swab" OR "double swab" OR "tape-lift" OR "adhesive tape" OR "fingermark" OR "fingerprint" OR "lip-print")',
  },
  {
    id: 'direct-pcr-extraction',
    number: 4,
    title: 'Direct PCR & DNA Extraction',
    thaiSubtitle: 'Direct PCR การสกัดดีเอ็นเอปริมาณน้อย และ STR',
    query:
      '("direct PCR" OR "DNA extraction" OR "low template DNA" OR "minimum cells" OR "STR profiling") AND ("touch DNA" OR "trace DNA" OR "forensic")',
  },
  {
    id: 'transfer-persistence',
    number: 5,
    title: 'DNA Transfer & Persistence',
    thaiSubtitle: 'การถ่ายทอด การปนเปื้อน และการคงอยู่ของดีเอ็นเอ',
    query:
      '("DNA transfer" OR "secondary transfer" OR "DNA persistence" OR "DNA prevalence" OR "activity level") AND ("forensic" OR "trace DNA" OR "STR")',
  },
  {
    id: 'mps-phenotyping-wildlife',
    number: 6,
    title: 'MPS, Phenotyping & Wildlife DNA',
    thaiSubtitle: 'MPS/NGS นิติพันธุศาสตร์ลักษณะปรากฏ และสัตว์ป่า',
    query:
      '("massively parallel sequencing" OR "forensic DNA phenotyping" OR "ancestry informative SNP" OR "wildlife forensic") AND ("forensic DNA" OR "touch DNA" OR "trace DNA")',
  },
]

export const SUBSTRATE_CHIPS: FilterChip[] = [
  { id: 'glass', label: 'Glass', queryTerm: '"glass"' },
  { id: 'plastic', label: 'Plastic', queryTerm: '"plastic"' },
  { id: 'fabric-cotton', label: 'Fabric / Cotton', queryTerm: '("fabric" OR "cotton" OR "textile")' },
  { id: 'metal', label: 'Metal', queryTerm: '"metal"' },
  { id: 'paper', label: 'Paper', queryTerm: '"paper"' },
  {
    id: 'fingermark-skin',
    label: 'Fingermark / Skin',
    queryTerm: '("fingermark" OR "fingerprint" OR "skin")',
  },
  {
    id: 'adhesive-tape',
    label: 'Adhesive Tape',
    queryTerm: '("adhesive tape" OR "tape")',
  },
  {
    id: 'post-blast-ied',
    label: 'Post-blast / IED',
    queryTerm: '("post-blast" OR "IED" OR "explosive")',
  },
  {
    id: 'illicit-drugs',
    label: 'Illicit Drugs',
    queryTerm: '("illicit drug" OR "narcotic" OR "drug packaging")',
  },
  { id: 'wildlife', label: 'Wildlife', queryTerm: '("wildlife" OR "species identification")' },
]

export const METHOD_CHIPS: FilterChip[] = [
  {
    id: 'fluorescent-staining',
    label: 'Fluorescent Staining',
    queryTerm: '("fluorescent" OR "Diamond Dye" OR "staining")',
  },
  { id: 'double-swab', label: 'Double Swab', queryTerm: '("double swab" OR "swabbing")' },
  { id: 'tape-lifting', label: 'Tape-lifting', queryTerm: '("tape-lift" OR "tape lifting")' },
  { id: 'direct-pcr', label: 'Direct PCR', queryTerm: '"direct PCR"' },
  { id: 'dna-extraction', label: 'DNA Extraction', queryTerm: '"DNA extraction"' },
  { id: 'qpcr', label: 'qPCR', queryTerm: '("qPCR" OR "real-time PCR" OR "quantification")' },
  { id: 'str-profiling', label: 'STR Profiling', queryTerm: '("STR" OR "short tandem repeat")' },
  { id: 'y-str', label: 'Y-STR', queryTerm: '"Y-STR"' },
  {
    id: 'mps-ngs',
    label: 'MPS / NGS',
    queryTerm: '("massively parallel sequencing" OR "next-generation sequencing" OR "MPS")',
  },
]

export const THAI_TOPIC_GROUPS: ThaiTopicGroup[] = [
  {
    id: 'thai-topic-1',
    number: 1,
    title: 'Shedder Status & Deposition',
    thaiSubtitle: 'สถานะการหลุดลอกของเซลล์และดีเอ็นเอสัมผัส',
    keywords: ['ดีเอ็นเอสัมผัส', 'การหลุดลอกของเซลล์', 'เซลล์เยื่อบุผิว', 'Shedder', 'Touch DNA'],
  },
  {
    id: 'thai-topic-2',
    number: 2,
    title: 'Latent / Touch DNA Visualization',
    thaiSubtitle: 'การย้อมสีเรืองแสงและตรวจหาสารพันธุกรรมแฝง',
    keywords: [
      'สารพันธุกรรมแฝง',
      'ดีเอ็นเอแฝง',
      'สีย้อมเรืองแสง',
      'ดีเอ็นเอปริมาณน้อย',
      'Latent DNA',
      'Trace DNA',
    ],
  },
  {
    id: 'thai-topic-3',
    number: 3,
    title: 'Sample Collection & Evidence',
    thaiSubtitle: 'การเก็บตัวอย่างวัตถุพยานและคราบชีวภาพ',
    keywords: [
      'รอยลายนิ้วมือแฝง',
      'การเก็บตัวอย่างดีเอ็นเอ',
      'วัตถุพยานชีวภาพ',
      'คราบชีวภาพ',
      'Double swab',
      'Tape-lift',
    ],
  },
  {
    id: 'thai-topic-4',
    number: 4,
    title: 'Direct PCR & DNA Extraction',
    thaiSubtitle: 'การสกัด การเพิ่มปริมาณดีเอ็นเอ และ STR',
    keywords: [
      'การสกัดดีเอ็นเอ',
      'การเพิ่มปริมาณดีเอ็นเอ',
      'นิติพันธุศาสตร์',
      'การตรวจพิสูจน์บุคคล',
      'Direct PCR',
      'STR',
    ],
  },
  {
    id: 'thai-topic-5',
    number: 5,
    title: 'DNA Transfer & Persistence',
    thaiSubtitle: 'การถ่ายทอด การปนเปื้อน และการคงอยู่ของดีเอ็นเอ',
    keywords: [
      'การถ่ายทอดดีเอ็นเอ',
      'การปนเปื้อนดีเอ็นเอ',
      'การคงอยู่ของดีเอ็นเอ',
      'DNA transfer',
      'Secondary transfer',
    ],
  },
  {
    id: 'thai-topic-6',
    number: 6,
    title: 'MPS, Phenotyping & Wildlife DNA',
    thaiSubtitle: 'นิติวิทยาศาสตร์สัตว์ป่าและการจำแนกชนิดพันธุ์',
    keywords: [
      'นิติวิทยาศาสตร์สัตว์ป่า',
      'การจำแนกชนิดสัตว์',
      'ความหลากหลายทางพันธุกรรม',
      'Wildlife forensic',
      'SNP',
    ],
  },
]
