import { normalizeFreeTextQuery } from '../utils/queryBuilder'
import { sanitizeExternalUrl } from '../utils/url'

export interface ThaiForensicDirectoryEntry {
  id: string
  thaiTitle: string
  englishTitle: string
  publisher: string
  focusNote: string
  url: string
  linkType: 'portal' | 'search'
  /** Base Google site-search query used only for non-portal directory entries */
  searchBaseQuery?: string
}

/**
 * Curated directory of core Thai Forensic Science, Legal Medicine, Criminology,
 * Medical Sciences, and SUT journals on ThaiJO.
 *
 * All 6 direct OJS portals (`forensic`, `dmsc`, `SUJST`, `ThaiJToxicol`, `JTJS`, `ams`)
 * support native OJS search at `<portalBase>/search/search?query=<encodedQuery>` (verified HTTP 200).
 */
export const THAI_FORENSIC_JOURNALS: ThaiForensicDirectoryEntry[] = [
  {
    id: 'jcfs-rpca',
    thaiTitle: 'วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (รร.นรต.)',
    englishTitle: 'Journal of Criminology and Forensic Science (RPCA)',
    publisher: 'คณะนิติวิทยาศาสตร์ โรงเรียนนายร้อยตำรวจ',
    focusNote: 'นิติวิทยาศาสตร์ วัตถุพยาน นิติพันธุศาสตร์ และอาชญาวิทยา (TCI กลุ่ม 1)',
    url: 'https://so02.tci-thaijo.org/index.php/forensic',
    linkType: 'portal',
  },
  {
    id: 'dmsc-bulletin',
    thaiTitle: 'วารสารกรมวิทยาศาสตร์การแพทย์',
    englishTitle: 'Bulletin of the Department of Medical Sciences',
    publisher: 'กรมวิทยาศาสตร์การแพทย์ กระทรวงสาธารณสุข',
    focusNote: 'วิทยาศาสตร์การแพทย์ ห้องปฏิบัติการ พิษวิทยา และชีวโมเลกุล (TCI กลุ่ม 2)',
    url: 'https://he02.tci-thaijo.org/index.php/dmsc',
    linkType: 'portal',
  },
  {
    id: 'sjst-sut',
    thaiTitle: 'วารสารเทคโนโลยีสุรนารี (SJST — มทส.)',
    englishTitle: 'Suranaree Journal of Science and Technology',
    publisher: 'มหาวิทยาลัยเทคโนโลยีสุรนารี (SUT)',
    focusNote: 'วารสารหลักของ มทส. สาขาวิทยาศาสตร์และเทคโนโลยี (TCI กลุ่ม 1, Scopus)',
    url: 'https://ph04.tci-thaijo.org/index.php/SUJST',
    linkType: 'portal',
  },
  {
    id: 'thai-j-toxicol',
    thaiTitle: 'วารสารพิษวิทยาไทย',
    englishTitle: 'Thai Journal of Toxicology',
    publisher: 'สมาคมพิษวิทยาแห่งประเทศไทย',
    focusNote: 'นิติพิษวิทยา สารเสพติด และสารพิษชีวภาพ (TCI กลุ่ม 2)',
    url: 'https://li01.tci-thaijo.org/index.php/ThaiJToxicol',
    linkType: 'portal',
  },
  {
    id: 'jtjs',
    thaiTitle: 'วารสารกระบวนการยุติธรรม',
    englishTitle: 'Journal of Thai Justice System',
    publisher: 'สำนักงานกิจการยุติธรรม กระทรวงยุติธรรม',
    focusNote: 'กระบวนการยุติธรรม พยานหลักฐาน และนิติวิทยาศาสตร์ (TCI กลุ่ม 2)',
    url: 'https://so04.tci-thaijo.org/index.php/JTJS',
    linkType: 'portal',
  },
  {
    id: 'arch-ahs',
    thaiTitle: 'Archives of Allied Health Sciences (เดิม: วารสารเทคนิคการแพทย์ฯ)',
    englishTitle: 'Formerly Journal of Medical Technology and Physical Therapy',
    publisher: 'คณะเทคนิคการแพทย์ มหาวิทยาลัยขอนแก่น',
    focusNote: 'เทคนิคการแพทย์และชีววิทยาห้องปฏิบัติการ (TCI กลุ่ม 1)',
    url: 'https://he01.tci-thaijo.org/index.php/ams',
    linkType: 'portal',
  },
  {
    id: 'jcfs-mahidol',
    thaiTitle: 'วารสารอาชญาวิทยาและนิติวิทยาศาสตร์ (ม.มหิดล)',
    englishTitle: 'Journal of Criminology and Forensic Science (Mahidol)',
    publisher: 'มหาวิทยาลัยมหิดล',
    focusNote: 'ค้นหาบทความนิติวิทยาศาสตร์และอาชญาวิทยาบน ThaiJO',
    url: 'https://www.google.com/search?q=site:tci-thaijo.org+%22%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B8%AA%E0%B8%B2%E0%B8%A3%E0%B8%AD%E0%B8%B2%E0%B8%8A%E0%B8%8D%E0%B8%B2%E0%B8%A7%E0%B8%B4%E0%B8%97%E0%B8%A2%E0%B8%B2%E0%B9%81%E0%B8%A5%E0%B8%B0%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B8%B4%E0%B8%A7%E0%B8%B4%E0%B8%97%E0%B8%A2%E0%B8%B2%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%95%E0%B8%A3%E0%B9%8C%22+%E0%B8%A1%E0%B8%AB%E0%B8%B4%E0%B8%94%E0%B8%A5',
    linkType: 'search',
    searchBaseQuery: 'site:tci-thaijo.org "วารสารอาชญาวิทยาและนิติวิทยาศาสตร์" มหิดล',
  },
  {
    id: 'thai-j-forensic-med',
    thaiTitle: 'วารสารนิติเวชศาสตร์',
    englishTitle: 'Thai Journal of Forensic Medicine',
    publisher: 'สมาคมแพทย์นิติเวชแห่งประเทศไทย / ฐานข้อมูล ThaiJO',
    focusNote: 'นิติเวชศาสตร์ การชันสูตร และนิติชีววิทยาในประเทศไทย',
    url: 'https://www.google.com/search?q=site:tci-thaijo.org+%22%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B8%AA%E0%B8%B2%E0%B8%A3%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B8%B4%E0%B9%80%E0%B8%A7%E0%B8%8A%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%95%E0%B8%A3%E0%B9%8C%22',
    linkType: 'search',
    searchBaseQuery: 'site:tci-thaijo.org "วารสารนิติเวชศาสตร์"',
  },
  {
    id: 'thai-j-genetics',
    thaiTitle: 'วารสารพันธุศาสตร์ไทย (Thai Journal of Genetics)',
    englishTitle: 'Thai Journal of Genetics',
    publisher: 'สมาคมพันธุศาสตร์แห่งประเทศไทย',
    focusNote: 'ค้นหาบทความพันธุศาสตร์และนิติพันธุศาสตร์ไทยบน ThaiJO',
    url: 'https://www.google.com/search?q=site:tci-thaijo.org+%22Thai+Journal+of+Genetics%22',
    linkType: 'search',
    searchBaseQuery: 'site:tci-thaijo.org "Thai Journal of Genetics"',
  },
]

/**
 * Builds the target URL for a ThaiJO forensic directory entry:
 * - For direct OJS portals (`linkType === 'portal'`):
 *   - Empty query -> opens the journal homepage directly (`journal.url`).
 *   - Non-empty query -> opens native OJS search (`<portalBase>/search/search?query=<encodedQuery>`).
 * - For search-only entries (`linkType === 'search'`):
 *   - Appends the active query cleanly to the journal's scoped site search.
 * Always passes through `sanitizeExternalUrl` for strict http(s) URL validation.
 */
export function buildThaiJournalSearchUrl(
  journal: ThaiForensicDirectoryEntry,
  rawQuery?: string,
): string | null {
  const cleaned = normalizeFreeTextQuery(rawQuery ?? '')
  const safeBase = sanitizeExternalUrl(journal.url)
  if (!safeBase) {
    return null
  }

  if (!cleaned) {
    return safeBase
  }

  if (journal.linkType === 'portal') {
    const portalBase = safeBase.replace(/\/+$/, '')
    return sanitizeExternalUrl(
      `${portalBase}/search/search?query=${encodeURIComponent(cleaned)}`,
    )
  }

  if (journal.searchBaseQuery) {
    const combined = `${journal.searchBaseQuery} ${cleaned}`.trim()
    return sanitizeExternalUrl(
      `https://www.google.com/search?q=${encodeURIComponent(combined)}`,
    )
  }

  return safeBase
}
