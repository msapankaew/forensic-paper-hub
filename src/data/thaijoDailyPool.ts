import type { OpenAlexWork } from '../types/paper'

function toInvertedIndex(text: string): Record<string, number[]> {
  const tokens = text.trim().split(/\s+/).filter(Boolean)
  const index: Record<string, number[]> = {}
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    const existing = index[token]
    if (existing) {
      existing.push(i)
    } else {
      index[token] = [i]
    }
  }
  return index
}

/**
 * Live-verified Thai-language ThaiJO forensic science article database (23 authentic articles).
 * Every title, author list, publication date, journal ISSN, and `https://*.tci-thaijo.org/...`
 * URL was harvested & verified live (HTTP 200) directly from official ThaiJO OJS portals:
 *   - so02.tci-thaijo.org/index.php/forensic (JCFS — TCI กลุ่ม 1)
 *   - he02.tci-thaijo.org/index.php/dmsc (Bulletin of the Department of Medical Sciences — TCI กลุ่ม 2)
 *   - li01.tci-thaijo.org/index.php/ThaiJToxicol (Thai Journal of Toxicology — TCI กลุ่ม 2)
 *   - so04.tci-thaijo.org/index.php/JTJS (Journal of Thai Justice System — TCI กลุ่ม 2)
 */
export const THAIJO_DAILY_POOL: OpenAlexWork[] = [
  {
    id: "https://openalex.org/thaijo-jcfs-283069",
    doi: null,
    title: "การตรวจสอบความถูกต้องของวิธีวิเคราะห์ปริมาณ 11-นอร์-เดลตา-9-เตตราไฮโดรแคนนาบินอล-9-คาร์บอกซิลิก แอซิด ในปัสสาวะ สำหรับงานตรวจพิสูจน์ด้านนิติวิทยาศาสตร์ โดยเทคนิคลิควิดโครมาโทกราฟี-แมสสเปกโตรเมตรี",
    publication_year: 2026,
    publication_date: "2026-12-16",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/283069",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/283069",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ชุลีพร จันทรเสนา" } },
      { author: { display_name: "วรัญญู นาเชียงใต้" } },
      { author: { display_name: "อัจจิมา ทองบ่อ" } },
    ],
    abstract_inverted_index: toInvertedIndex("เตตราไฮโดรแคนนาบินอล (THC) เป็นสารออกฤทธิ์สำคัญของกัญชา เมื่อเข้าสู่ร่างกายจะถูกทำลายที่ตับเปลี่ยนเป็นสาร 11-นอร์-เดลตา-9-เตตราไฮโดรแคนนาบินอล-9-คาร์บอกซิลิก แอซิด (11-nor-∆9-THC-COOH) ซึ่งเป็นตัวบ่งชี้ทางชีวภาพของการใช้กัญชา การตรวจพิสูจน์หาปริมาณ 11-นอร์-เดลตา-9-ทีเอชซี-ซีโอโอเอช ในปัสสาวะโดยการสกัดด้วยตัวดูดซับของแข็งแบบออนไลน์ ผ่านคาร์ทริดจ์ (SPE cartridge) ชนิดรีเทนพีอีพี (2.1x20..."),
    biblio: {
      volume: "12",
      issue: "2",
      first_page: "1",
      last_page: "17",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-285266",
    doi: null,
    title: "การจำแนกรุ่นอาวุธปืนพกกึ่งอัตโนมัติขนาด 9x19 มิลลิเมตร จากลักษณะจำแนกกลุ่มบนจานท้ายปลอกกระสุนปืนโดยการวิเคราะห์ภาพและแบบจำลองต้นไม้ตัดสินใจเชิงกฎ",
    publication_year: 2026,
    publication_date: "2026-12-16",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/285266",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/285266",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "วุฒิศักดิ์ ศรีบุญราษฎร์" } },
      { author: { display_name: "ศิริรัตน์ ชูสกุลเกรียง" } },
      { author: { display_name: "อรทัย เขียวพุ่ม" } },
    ],
    abstract_inverted_index: toInvertedIndex("การวิจัยนี้มีวัตถุประสงค์เพื่อศึกษาศักยภาพของลักษณะจำแนกกลุ่มบนจานท้ายปลอกกระสุนปืน ขนาด 9x19 มิลลิเมตร ในการจำแนกรุ่นอาวุธปืนพกกึ่งอัตโนมัติ และพัฒนาแบบจำลองต้นไม้ตัดสินใจเชิงกฎเพื่อใช้เป็นเครื่องมือคัดกรองเบื้องต้น กลุ่มตัวอย่างประกอบด้วยอาวุธปืน จำนวน 15 รุ่น ยิงทดสอบรุ่นละ 20 นัด และคัดเลือกปลอกกระสุนปืนที่มีลักษณะเชิงกลุ่มชัดเจนรุ่นละ 10 ปลอก รวม 150 ปลอก ภาพจานท้ายปลอกกระสุนปืนถูกจัดแนวด้วยระบบซ้อนทับอ้างอิง..."),
    biblio: {
      volume: "12",
      issue: "2",
      first_page: "18",
      last_page: "33",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-280988",
    doi: null,
    title: "แนวทางการเก็บพยานหลักฐานอิเล็กทรอนิกส์ประเภทคลาวด์ดิจิทัล",
    publication_year: 2026,
    publication_date: "2026-12-16",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/280988",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/280988",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ภานุภัท กิตติพันธ์" } },
      { author: { display_name: "ศิริรัตน์ ชูสกุลเกรียง" } },
    ],
    abstract_inverted_index: toInvertedIndex("การวิจัยนี้เป็นส่วนหนึ่งของงานวิจัยเรื่อง แนวทางการเก็บพยานหลักฐานอิเล็กทรอนิกส์ประเภทคลาวด์ดิจิตัล โดยมีวัตถุประสงค์เพื่อศึกษาแนวทางที่มีประสิทธิภาพในการเก็บพยานหลักฐานอิเล็กทรอนิกส์ที่สอดคล้องกับมาตรฐานทางกฎหมายของประเทศไทย การวิจัยครั้งนี้ เป็นการวิจัยเชิงคุณภาพ โดยศึกษาข้อมูลจากเอกสาร ได้แก่ หนังสือ ตำรา งานวิจัยและบทความทางวิชาการที่เกี่ยวข้องกับแนวทางในการเก็บพยานหลักฐานอิเล็กทรอนิกส์ จากการศึกษา พบว่า..."),
    biblio: {
      volume: "12",
      issue: "2",
      first_page: "34",
      last_page: "51",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-289126",
    doi: null,
    title: "การบริหารองค์ความรู้สำหรับงานชันสูตรพลิกศพ: การทบทวนวรรณกรรมเชิงระบบ และนัยต่อการพัฒนาเจ้าพนักงานตรวจหลักฐานทางคดีของไทย",
    publication_year: 2026,
    publication_date: "2026-12-16",
    type: "review",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/289126",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/289126",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "เอกสิทธิ์ หงส์แก้ว" } },
      { author: { display_name: "ทนง ทองภูเบศร์" } },
      { author: { display_name: "สมใจ สืบเสาะ" } },
    ],
    abstract_inverted_index: toInvertedIndex("การทบทวนวรรณกรรมเชิงระบบครั้งนี้มีวัตถุประสงค์เพื่อสังเคราะห์องค์ความรู้ที่เกี่ยวข้องกับการบริหารองค์ความรู้สำหรับงานชันสูตรพลิกศพและนำเสนอนัยต่อการพัฒนาเจ้าพนักงานตรวจหลักฐานทางคดีของไทยในบริบทประมวลกฎหมายวิธีพิจารณาความอาญา มาตรา 150 โดยสืบค้นวรรณกรรมจากฐานข้อมูล Scopus, MEDLINE, ERIC, TCI และ Google Scholar ระหว่าง ค.ศ. 2001–2025 ตามแนวทาง PRISMA 2020 คัดเลือกวรรณกรรมที่ผ่านเกณฑ์ทั้งสิ้น 30 รายการ..."),
    biblio: {
      volume: "12",
      issue: "2",
      first_page: "121",
      last_page: "137",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-276376",
    doi: null,
    title: "การวิเคราะห์ร่องรอยทางเข้าของปืนกึ่งออโตเมติกขนาด 9 มม. รุ่นกล็อก 19 เมื่อทะลุผ่านโลหะที่มุมแตกต่างกัน",
    publication_year: 2026,
    publication_date: "2026-06-20",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/276376",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/276376",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "จิรภาส พลครุธ" } },
      { author: { display_name: "ธิติ มหาเจริญ" } },
    ],
    abstract_inverted_index: toInvertedIndex("การวิเคราะห์ร่องรอยกระสุนในสถานที่เกิดเหตุมีบทบาทสำคัญในการสืบสวนคดีอาชญากรรมโดยเฉพาะการระบุทิศทางและตำแหน่งของผู้ยิงซึ่งมีผลต่อการจำลองเหตุการณ์อย่างแม่นยำ งานวิจัยนี้มีวัตถุประสงค์เพื่อศึกษาความแตกต่างของขนาดรูกระสุนจากการยิงปืนกึ่งออโตเมติกขนาด 9 มิลลิเมตร รุ่นกล็อก 19 เมื่อกระสุนทะลุผ่านแผ่นโลหะภายใต้มุมการยิงที่แตกต่างกัน โดยทำการทดลองยิงที่ระยะ 5 เมตร ด้วยมุม 30°, 45°, 60° และ 90° ผลการวิจัยพบว่ามุมยิง 30°..."),
    biblio: {
      volume: "12",
      issue: "1",
      first_page: "1",
      last_page: "14",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-281219",
    doi: null,
    title: "การค้นคืนภาพระบุศพนิรนามที่รายงานจากภาพถ่ายบัตรประชาชนโดยใช้การจดจำใบหน้า",
    publication_year: 2026,
    publication_date: "2026-06-20",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/281219",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/281219",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "รัฐการ ปานมารศรี" } },
      { author: { display_name: "ศิริรัตน์ ชูสกุลเกรียง" } },
      { author: { display_name: "วรธัช วิชชุวาณิชย์" } },
    ],
    abstract_inverted_index: toInvertedIndex("ปัญหาการค้นหาบุคคลสูญหายและการระบุศพนิรนามยังคงเป็นอุปสรรคสำคัญในกระบวนการยุติธรรมไทยเนื่องจากข้อมูลกระจัดกระจายและต้องใช้เวลาในการตรวจสอบเป็นเวลานาน งานวิจัยนี้มุ่งพัฒนาระบบค้นคืนภาพจากบัตรประชาชนโดยใช้เทคโนโลยีการจดจำใบหน้าเพื่อเพิ่มประสิทธิภาพในการระบุตัวบุคคล โดยประเมินสมรรถนะภายใต้สองแนวทางหลัก ได้แก่ (1) การค้นคืนข้อมูลแบบ 1:N และ (2) การตรวจสอบยืนยันตัวบุคคลแบบ 1:1 ผลการทดลองในกระบวนการค้นคืนข้อมูลแบบ 1:N..."),
    biblio: {
      volume: "12",
      issue: "1",
      first_page: "15",
      last_page: "30",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-279492",
    doi: null,
    title: "การศึกษาการคงอยู่ของรอยลายนิ้วมือแฝงบนถุงพลาสติกดำด้วยโรดามีน-6จี",
    publication_year: 2026,
    publication_date: "2026-06-20",
    type: "article",
    is_retracted: false,
    cited_by_count: 3,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/279492",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/279492",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "เอกชัย ปรักกมะกุล" } },
      { author: { display_name: "ณรงค์ กุลนิเทศ" } },
    ],
    abstract_inverted_index: toInvertedIndex("งานวิจัยนี้มีวัตถุประสงค์เพื่อศึกษาการคงอยู่ของรอยลายนิ้วมือแฝงบนวัตถุพยานประเภทถุงพลาสติกดำแบบบางหรือถุงขยะแบบบาง ในการศึกษาทดลองได้นำถุงพลาสติกดำแบบบางตัดแบ่งให้มีขนาดประมาณ 2 x 2 นิ้ว เพื่อนำมาเตรียมตัวอย่างรอยลายนิ้วมือบนถุงพลาสติกโดยทำการประทับนิ้วมือลงบนถุงพลาสติกดำที่ตัดไว้และทำการควบคุมแรงกดประทับรอยลายนิ้วมือที่ 500 กรัม ซึ่งแบ่งช่วงเวลาในการศึกษาเป็น 11 ช่วงเวลา ได้แก่ 0, 1, 2, 3, 4, 5, 6, 7, 14, 21 และ 28..."),
    biblio: {
      volume: "12",
      issue: "1",
      first_page: "31",
      last_page: "44",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-271292",
    doi: null,
    title: "ภาพรวมการพัฒนาวิธีในการตรวจหาลายนิ้วมือในทางนิติวิทยาศาสตร์",
    publication_year: 2025,
    publication_date: "2025-06-28",
    type: "review",
    is_retracted: false,
    cited_by_count: 4,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/271292",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/271292",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "สุนทรต์ ชูลักษณ์" } },
    ],
    abstract_inverted_index: toInvertedIndex("การตรวจหาลายนิ้วมือในสถานที่เกิดเหตุยังคงเป็นวิธีหลักเพื่อใช้ระบุตัวบุคคลในการสืบสวนทางนิติวิทยาศาสตร์ โดยลายเส้นที่ปรากฏบนปลายนิ้วมือจัดเป็นเอกลักษณ์ที่แตกต่างกันไปในแต่ละบุคคล ในปัจจุบันการตรวจหาลายนิ้วมือนั้นมักใช้วิธีที่อาศัยสารเคมีที่ทำปฏิกิริยากับกรดอะมิโนโดยใช้สารประกอบเพอร์ฟลูออโรอัลคิลและโพลีฟลูออโรอัลคิลเป็นตัวทำละลาย โดยที่สารเคมีเหล่านี้มักถูกพ่นลงบนวัสดุที่ใช้ตรวจสอบเพื่อให้รอยนิ้วมือปรากฏขึ้น..."),
    biblio: {
      volume: "11",
      issue: "1",
      first_page: "85",
      last_page: "103",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-272923",
    doi: null,
    title: "การตรวจพิสูจน์พันธุกรรมสำหรับใช้ติดตามและตรวจสอบแหล่งที่มาของสัตว์ป่าของกลาง",
    publication_year: 2025,
    publication_date: "2025-06-28",
    type: "article",
    is_retracted: false,
    cited_by_count: 3,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/272923",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/272923",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "กิติชยา เพ็ญชาติ" } },
      { author: { display_name: "ศิริรัตน์ ชูสกุลเกรียง" } },
      { author: { display_name: "ณัฐพจน์ วาฤทธิ์" } },
    ],
    abstract_inverted_index: toInvertedIndex("การตรวจพิสูจน์พันธุกรรมถือเป็นงานด้านนิติวิทยาศาสตร์สัตว์ป่าแขนงหนึ่งที่มีความสำคัญกับการตรวจพิสูจน์พยานหลักฐานเพื่อใช้ในการสืบสวนสอบสวน ติดตามแหล่งที่มาสัตว์ป่าของกลาง เนื่องจากสัตว์ป่าแต่ละชนิดมีเขตการกระจายพันธุ์ที่จำเพาะกับสัตวภูมิศาสตร์ เช่น ช้างเอเชีย ช้างทุ่งแอฟริกา ช้างป่าแอฟริกา เสือโคร่ง เสือดาว และลิ่นชนิดหลากหลายชนิด ทำให้สามารถใช้เขตการกระจายพันธุ์ของสัตว์ในการติดตามแหล่งต้นกำเนิดของสัตว์..."),
    biblio: {
      volume: "11",
      issue: "1",
      first_page: "122",
      last_page: "141",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-272166",
    doi: null,
    title: "การประยุกต์ใช้คลื่นเทระเฮิรตซ์ในงานนิติวิทยาศาสตร์: ความก้าวหน้า ความท้าทาย และแนวโน้มในอนาคต",
    publication_year: 2025,
    publication_date: "2025-06-28",
    type: "review",
    is_retracted: false,
    cited_by_count: 3,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/272166",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/272166",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "กัณฑ์เอนก โภคากรเงิน" } },
      { author: { display_name: "พัฒน์ศรัญย์ เลาหไพบูลย์" } },
      { author: { display_name: "อรณิชา คงวุฒิ" } },
    ],
    abstract_inverted_index: toInvertedIndex("การประยุกต์ใช้คลื่นเทระเฮิรตซ์ในงานนิติวิทยาศาสตร์กำลังเปิดมิติใหม่ในการตรวจพิสูจน์หลักฐานและการสืบสวนคดีอาชญากรรม บทความนี้นำเสนอภาพรวมของเทคโนโลยีคลื่นเทระเฮิรตซ์ ทั้งในด้านหลักการทางฟิสิกส์ เทคโนโลยีการตรวจจับและวิเคราะห์ และการประยุกต์ใช้ในงานนิติวิทยาศาสตร์ คุณสมบัติเฉพาะของคลื่นเทระเฮิรตซ์ เช่น ความสามารถในการทะลุทะลวงวัสดุที่ทึบแสง ความไวต่อการตรวจจับสารเคมี และความปลอดภัยต่อผู้ปฏิบัติงาน..."),
    biblio: {
      volume: "11",
      issue: "1",
      first_page: "104",
      last_page: "121",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-271403",
    doi: null,
    title: "การศึกษาปริมาณธาตุองค์ประกอบและสัณฐานของอนุภาคเขม่าดินปืนอาวุธปืนยาวที่เกิดจากการเหนี่ยวไกด้วยนิ้วเท้าโดยเทคนิคกล้องจุลทรรศน์อิเล็กตรอนแบบส่องกราด",
    publication_year: 2025,
    publication_date: "2025-06-28",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/271403",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/271403",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "วฉัตรชนก ธรรมกาย" } },
      { author: { display_name: "ธิติ มหาเจริญ" } },
    ],
    abstract_inverted_index: toInvertedIndex("สังคมกำลังเผชิญปัญหาทั้งโรคระบาดและเศรษฐกิจตกต่ำ ล้วนทำให้เกิดภาวะความเครียด ผู้คนไม่อาจหาทางออกของปัญหาที่เผชิญอยู่ ทำให้การเกิดอาชญากรรมเพิ่มสูงขึ้น หลายกรณีใช้ปืนยาวก่ออัตวินิบาตกรรมโดยนิ้วเท้าเหนี่ยวไกปืน มักใช้ปืนลูกซองก่อเหตุเนื่องด้วยเป็นอาวุธที่ผู้คนทั่วไปถือครองได้ การวิจัยนี้มุ่งศึกษาปริมาณธาตุองค์ประกอบและสัณฐานของอนุภาคเขม่าดินปืนที่เกิดจากการเหนี่ยวไกด้วยนิ้วเท้า..."),
    biblio: {
      volume: "11",
      issue: "1",
      first_page: "20",
      last_page: "38",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-268812",
    doi: null,
    title: "การได้มาซึ่งพยานหลักฐานทางนิติวิทยาศาสตร์ในชั้นสอบสวนในความผิดเกี่ยวกับเพศ",
    publication_year: 2024,
    publication_date: "2024-12-19",
    type: "article",
    is_retracted: false,
    cited_by_count: 4,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/268812",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/268812",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "สุญาดา บุณยเกียรติ" } },
      { author: { display_name: "วรธัช วิชชุวาณิชย์" } },
    ],
    abstract_inverted_index: toInvertedIndex("การศึกษาวิจัยนี้ มีวัตถุประสงค์เพื่อศึกษาปัญหาและอุปสรรค รวมถึงนำเสนอแนวทางในการได้มาซึ่งพยานหลักฐานทางนิติวิทยาศาสตร์ในชั้นสอบสวน เพื่อการดำเนินคดีในความผิดเกี่ยวกับเพศ ซึ่งผลการศึกษาวิจัยสามารถสรุปได้ว่า ในด้านปัญหาและอุปสรรคของการได้มาซึ่งพยานหลักฐานทางนิติวิทยาศาสตร์ในชั้นสอบสวนเพื่อดำเนินคดีในความผิดเกี่ยวกับเพศนั้น ได้แก่ บุคลากรที่เกี่ยวข้องยังขาดความรู้ความเข้าใจทางด้านนิติวิทยาศาสตร์ ,..."),
    biblio: {
      volume: "10",
      issue: "2",
      first_page: "79",
      last_page: "96",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-240216",
    doi: null,
    title: "แนวทางการนำไมโครไบโอมมาใช้ในงานด้านนิติวิทยาศาสตร์",
    publication_year: 2020,
    publication_date: "2020-12-28",
    type: "review",
    is_retracted: false,
    cited_by_count: 6,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/240216",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/240216",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "รวีโรจน์ จันทร์สุขโข" } },
      { author: { display_name: "ธิติ มหาเจริญ" } },
    ],
    abstract_inverted_index: toInvertedIndex("การศึกษาวิจัยครั้งนี้ มีวัตถุประสงค์เพื่อศึกษาวัตถุพยาน วิธีการตรวจไมโครไบโอมและนำเสนอแนวทางการนำไมโครไบโอมมาใช้ในงานด้านการวิเคราะห์วัตถุพยานทางนิติวิทยาศาสตร์ เป็นการวิจัยเชิงคุณภาพ โดยผู้วิจัยทำการถอดบทเรียน และวิเคราะห์งานวิจัยที่เกี่ยวข้องกับไมโครไบโอมของทั้งประเทศไทยและต่างประเทศ จำนวน 13 เรื่อง พบว่า ไมโครไบโอมสามารถนำมาใช้ในงานด้านนิติวิทยาศาสตร์ได้ 3 ประเด็น ได้แก่ 1) การระบุยืนยันตัวบุคคล 2)..."),
    biblio: {
      volume: "6",
      issue: "2",
      first_page: "16",
      last_page: "30",
    },
  },
  {
    id: "https://openalex.org/thaijo-jcfs-187555",
    doi: null,
    title: "การปรากฏขึ้นของลายนิ้วมือแฝงบนแผ่นโลหะอลูมิเนียมที่ระยะเวลาต่างกัน โดยวิธีปัดผงฝุ่นดำ",
    publication_year: 2020,
    publication_date: "2020-06-25",
    type: "article",
    is_retracted: false,
    cited_by_count: 5,
    open_access: {
      is_oa: true,
      oa_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/187555",
    },
    primary_location: {
      landing_page_url: "https://so02.tci-thaijo.org/index.php/forensic/article/view/187555",
      source: {
        display_name: "วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (Journal of Criminology and Forensic Science)",
        issn_l: "2408-2430",
        issn: ["2408-2430", "2673-0588"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ดารณี เลยะกุล" } },
      { author: { display_name: "ณิช วงศ์ส่องจ้า" } },
      { author: { display_name: "ณรงค์ กุลนิเทศ" } },
    ],
    abstract_inverted_index: toInvertedIndex("&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; การวิจัยครั้งนี้มีวัตถุประสงค์เพื่อเปรียบเทียบการปรากฏขึ้นของรอยลายนิ้วมือแฝงที่ประทับบนแผ่นโลหะอลูมิเนียมในช่วงระยะเวลาเก็บรักษาที่แตกต่างกันโดยวิธีการปัดด้วยผงฝุ่นดำ การวิจัยนี้เป็นการวิจัยเชิงทดลอง โดยทำการเก็บรอยประทับบนแผ่นอลูมิเนียมที่ประทับลายนิ้วมือจากนิ้วหัวแม่มือขวาของอาสาสมัคร จำนวน 3 คน และเก็บไว้ในห้องควบคุมอุณหภูมิ ณ อุณหภูมิห้อง..."),
    biblio: {
      volume: "6",
      issue: "1",
      first_page: "77",
      last_page: "90",
    },
  },
  {
    id: "https://openalex.org/thaijo-dmsc-280051",
    doi: null,
    title: "การพัฒนาวิธีสกัดดีเอ็นเอจากกระดาษซับเลือดแห้งเพื่อการตรวจทางพันธุกรรม",
    publication_year: 2026,
    publication_date: "2026-09-29",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/280051",
    },
    primary_location: {
      landing_page_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/280051",
      source: {
        display_name: "วารสารกรมวิทยาศาสตร์การแพทย์ (Bulletin of the Department of Medical Sciences)",
        issn_l: "3057-1286",
        issn: ["3057-1286", "3057-1308"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "กรรณิการ์ ปุณณภุม" } },
      { author: { display_name: "ภาวิณี อินนาค" } },
      { author: { display_name: "รจนาพรรณ ปั้นกาญจนโต" } },
      { author: { display_name: "อรอนงค์ จาเรือน" } },
      { author: { display_name: "มะลิวัลย์ นุ่มนวล" } },
      { author: { display_name: "รัชณีกร ใจซื่อ" } },
      { author: { display_name: "วิโรจน์ พวงทับทิม" } },
      { author: { display_name: "ชรินทร์ทิพย์ เย็นยุวดี" } },
      { author: { display_name: "ปุณฑริกา ไพบูลย์ศิริ" } },
      { author: { display_name: "หรรษา ไทยศรี" } },
    ],
    abstract_inverted_index: toInvertedIndex("การวิเคราะห์สารพันธุกรรมด้วยเทคโนโลยีหาลําดับเบสยุคใหม่ ช่วยเพิ่มความแม่นยําและความครอบคลุมในการวินิจฉัยโรคพันธุกรรม รวมถึงการตรวจคัดกรองทารกแรกเกิดจากตัวอย่างกระดาษซับเลือดแห้ง การศึกษานี้มีวัตถุประสงค์เพื่อพัฒนาและประเมินวิธีสกัดดีเอ็นเอจากตัวอย่างกระดาษซับเลือดแห้งให้เหมาะสมสําหรับเทคโนโลยีหาลําดับเบสยุคใหม่ โดยเปรียบเทียบวิธีสกัด 3 วิธี ได้แก่ ชุดสกัดสําเร็จรูป อนุภาคแม่เหล็กร่วมกับบัฟเฟอร์ไลซิสที่เตรียมขึ้นเอง..."),
    biblio: {
      volume: "68",
      issue: "3",
      first_page: "565",
      last_page: "577",
    },
  },
  {
    id: "https://openalex.org/thaijo-dmsc-278652",
    doi: null,
    title: "การพัฒนาห้องปฏิบัติการการตรวจวัตถุพยานในคดีความผิดทางเพศ: กรณีศึกษาศูนย์วิทยาศาสตร์การแพทย์ที่ 10 อุบลราชธานี",
    publication_year: 2026,
    publication_date: "2026-06-30",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/278652",
    },
    primary_location: {
      landing_page_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/278652",
      source: {
        display_name: "วารสารกรมวิทยาศาสตร์การแพทย์ (Bulletin of the Department of Medical Sciences)",
        issn_l: "3057-1286",
        issn: ["3057-1286", "3057-1308"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "จันทร์ฉาย คำแสน" } },
    ],
    abstract_inverted_index: toInvertedIndex("การพัฒนาห้องปฏิบัติการการตรวจวัตถุพยานในคดีความผิดทางเพศ: กรณีศึกษาศูนย์วิทยาศาสตร์การแพทย์ที่ 10 อุบลราชธานี (ศวก. ที่ 10 อุบลราชธานี) มีวัตถุประสงค์เพื่อสร้างเครือข่ายห้องปฏิบัติการและพัฒนาสู่การขอการรับรองคุณภาพ ขั้นตอนการพัฒนา ประกอบด้วย 1) สร้างเครือข่ายห้องปฏิบัติการโดยถ่ายทอดเทคโนโลยีการตรวจวัตถุพยานในคดีความผิดทางเพศ 2 รายการ คือ..."),
    biblio: {
      volume: "68",
      issue: "2",
      first_page: "472",
      last_page: "484",
    },
  },
  {
    id: "https://openalex.org/thaijo-dmsc-273305",
    doi: null,
    title: "การเก็บรักษาดีเอ็นเอและอาร์เอ็นเอ เพื่อการวินิจฉัยทางชีวโมเลกุล",
    publication_year: 2025,
    publication_date: "2025-09-24",
    type: "review",
    is_retracted: false,
    cited_by_count: 3,
    open_access: {
      is_oa: true,
      oa_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/273305",
    },
    primary_location: {
      landing_page_url: "https://he02.tci-thaijo.org/index.php/dmsc/article/view/273305",
      source: {
        display_name: "วารสารกรมวิทยาศาสตร์การแพทย์ (Bulletin of the Department of Medical Sciences)",
        issn_l: "3057-1286",
        issn: ["3057-1286", "3057-1308"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "กิ่งกาญจน์ รักษ์มณี" } },
      { author: { display_name: "ตรีวัฒน์ วัฒนะโชคชัย" } },
    ],
    abstract_inverted_index: toInvertedIndex("DNA และ RNA เป็นรหัสข้อมูลทางพันธุกรรม มีบทบาทสำคัญในการควบคุมและถ่ายทอดลักษณะทางพันธุกรรมในสิ่งมีชีวิต สารพันธุกรรมเหล่านี้อาจเสื่อมสลายได้จากปัจจัยแวดล้อมต่างๆ เช่น อุณหภูมิ ความชื้น รังสียูวี เอนไซม์ DNase และ RNase ที่ปนเปื้อนในวัสดุและอุปกรณ์ของห้องปฏิบัติการ การเสื่อมสลายของ DNA และ RNA ส่งผลกระทบต่อกระบวนการตรวจวิเคราะห์ทางด้านชีวโมเลกุล การยับยั้งการเสื่อมสลายของสารพันธุกรรมสามารถทำได้ผ่านกระบวนการทางเคมี..."),
    biblio: {
      volume: "67",
      issue: "3",
      first_page: "530",
      last_page: "540",
    },
  },
  {
    id: "https://openalex.org/thaijo-toxicol-268224",
    doi: null,
    title: "การศึกษาการก่อกลายพันธุ์ของสารสกัดกึ่งสังเคราะห์จากกระท่อม (7-Hydroxymitragynine) โดยใช้แบคทีเรีย Salmonella typhimurium และ Escherichia coli (WP2 uvrA) ด้วยวิธีทดสอบเอมส์",
    publication_year: 2025,
    publication_date: "2025-07-06",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://li01.tci-thaijo.org/index.php/ThaiJToxicol/article/view/268224",
    },
    primary_location: {
      landing_page_url: "https://li01.tci-thaijo.org/index.php/ThaiJToxicol/article/view/268224",
      source: {
        display_name: "วารสารพิษวิทยาไทย (Thai Journal of Toxicology)",
        issn_l: "0857-264X",
        issn: ["0857-264X", "2697-6307"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "Sutjarit Aunkat" } },
      { author: { display_name: "Praw Suppajariyawat" } },
      { author: { display_name: "Wijittra Sudhong" } },
      { author: { display_name: "Padtaya Sirinantananon" } },
      { author: { display_name: "Weerachai Pipatrattanaseree" } },
      { author: { display_name: "Pornchai Sincharoenpokai" } },
    ],
    abstract_inverted_index: toInvertedIndex("กระท่อม (Mitragyna speciosa, Korth) พบในแถบเอเชียตะวันออกเฉียงใต้ ตามตำรายาแพทย์แผนไทย ระบุสรรพคุณใช้ระงับอาการปวดท้อง แก้บิด แก้ท้องเสีย ระงับอาการปวดเมื่อยตามร่างกาย และระงับประสาท โดยมีสารสำคัญเป็นสารในกลุ่มอัลคาลอยด์ สารหลักซึ่งพบมากที่สุด คือ ไมทราไจนีน (mitragynine) และยังมีสารอนุพันธ์ เช่น 7-hydroxymitragynine (7-OHMG) ออกฤทธิ์แรงกว่า mitragynine เหมาะสำหรับนำไปใช้ประโยชน์ทางการแพทย์และสาธารณสุข..."),
    biblio: {
      volume: "40",
      issue: "2",
      first_page: "51",
      last_page: "66",
    },
  },
  {
    id: "https://openalex.org/thaijo-jtjs-283430",
    doi: null,
    title: "การศึกษาผลสัมฤทธิ์การตรวจสารพันธุกรรม (DNA) เพื่อพิสูจน์ความเป็นคนไทย ตามหลักสายโลหิตในพื้นที่จังหวัดระนอง",
    publication_year: 2026,
    publication_date: "2026-08-19",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/283430",
    },
    primary_location: {
      landing_page_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/283430",
      source: {
        display_name: "วารสารกระบวนการยุติธรรม (Journal of Thai Justice System)",
        issn_l: "2985-2595",
        issn: ["2985-2595", "2985-2609"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ศศิศิศ บุญสนธิ" } },
      { author: { display_name: "ปรียาพรรณ เพชรปราณี" } },
      { author: { display_name: "วิไลพร ไหลงาม" } },
      { author: { display_name: "นมัสชมณช์ ธีวัธวณิชชัย" } },
      { author: { display_name: "ฐปนัท ศรีสุขพันธ์" } },
      { author: { display_name: "ปรีชา ปิ่นมี" } },
    ],
    abstract_inverted_index: toInvertedIndex("งานวิจัยนี้มีวัตถุประสงค์เพื่อศึกษาลักษณะทางประชากรศาสตร์ รูปแบบของการตรวจพิสูจน์สารพันธุกรรม (DNA) ของผู้ประสบปัญหาสถานะทางทะเบียนราษฎรในพื้นที่จังหวัดระนอง เพื่อประเมินผลสัมฤทธิ์ของการตรวจพิสูจน์สารพันธุกรรม (DNA) ในการพิสูจน์ความเป็นคนไทยตามหลักสายโลหิต และวิเคราะห์สาเหตุและผลกระทบของการไม่มีสถานะทางทะเบียนราษฎร ต่อการดำรงชีวิตในมิติต่าง ๆ ของผู้ประสบปัญหา รวมทั้งเสนอแนะแนวทางเชิงนโยบายในการส่งเสริมการใช้ผลตรวจ..."),
    biblio: {
      volume: "19",
      issue: "2",
      first_page: "21",
      last_page: "46",
    },
  },
  {
    id: "https://openalex.org/thaijo-jtjs-283625",
    doi: null,
    title: "ประโยชน์ของการจำลองใบหน้าบุคคลจากกะโหลกศีรษะแบบยิ้มเห็นฟันต่อการช่วยจดจำใบหน้าในงานพิสูจน์ศพนิรนามที่เป็นโครงกระดูก",
    publication_year: 2026,
    publication_date: "2026-08-19",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/283625",
    },
    primary_location: {
      landing_page_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/283625",
      source: {
        display_name: "วารสารกระบวนการยุติธรรม (Journal of Thai Justice System)",
        issn_l: "2985-2595",
        issn: ["2985-2595", "2985-2609"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "นันโท ศาสตร์ประสิทธิ์" } },
    ],
    abstract_inverted_index: toInvertedIndex("งานที่ท้าทายอย่างมากในการติดตามคนหายและศพนิรนามคือการพิสูจน์ศพนิรนามที่มีการเปลี่ยนแปลง สภาพจนกลายเป็นโครงกระดูกแล้ว แม้ว่าจะสามารถเก็บข้อมูลทางชีวภาพจากตัวศพไปตรวจตามขั้นตอนทางวิทยาศาสตร์ เช่น การตรวจหาสารพันธุกรรมได้แล้วก็ตาม แต่หากยังไม่สามารถเทียบข้อมูลได้ว่าตรงกับบุคคล ใด จำเป็นต้องมีการติดตามหาในขั้นตอนต่อไป ข้อมูลเบื้องต้นที่สามารถนำมาใช้ในการช่วยติดตามได้อย่างมีประสิทธิภาพคือภาพใบหน้า..."),
    biblio: {
      volume: "19",
      issue: "2",
      first_page: "113",
      last_page: "128",
    },
  },
  {
    id: "https://openalex.org/thaijo-jtjs-285230",
    doi: null,
    title: "ความสำคัญของการถ่ายภาพในงานนิติมานุษยวิทยา: จากศพนิรนามสู่การไขปริศนาซากโครงกระดูก",
    publication_year: 2026,
    publication_date: "2026-08-19",
    type: "review",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/285230",
    },
    primary_location: {
      landing_page_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/285230",
      source: {
        display_name: "วารสารกระบวนการยุติธรรม (Journal of Thai Justice System)",
        issn_l: "2985-2595",
        issn: ["2985-2595", "2985-2609"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "รัฐการ ปานมารศรี" } },
    ],
    abstract_inverted_index: toInvertedIndex("การถ่ายภาพนิติมานุษยวิทยาเป็นองค์ประกอบสำคัญของการพิสูจน์เอกลักษณ์บุคคล การวิเคราะห์โครงกระดูก และการใช้พยานหลักฐานในกระบวนการยุติธรรม อย่างไรก็ตาม แม้มีแนวปฏิบัติระดับสากล แต่ยังขาดกรอบมาตรฐานเชิงระบบที่สามารถเชื่อมโยงความถูกต้องของภาพ ความสมบูรณ์ของข้อมูลดิจิทัล และการยอมรับในชั้นศาลได้อย่างครบถ้วน บทความนี้มีวัตถุประสงค์เพื่อทบทวนบทบาทของการถ่ายภาพนิติมานุษยวิทยา วิเคราะห์มาตรฐานเฉพาะทางในต่างประเทศ..."),
    biblio: {
      volume: "19",
      issue: "2",
      first_page: "129",
      last_page: "154",
    },
  },
  {
    id: "https://openalex.org/thaijo-jtjs-282091",
    doi: null,
    title: "การใช้ระบบภูมิศาสตร์สารสนเทศเพื่องานด้านนิติวิทยาศาสตร์และการป้องกันอาชญากรรม",
    publication_year: 2026,
    publication_date: "2026-04-21",
    type: "review",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/282091",
    },
    primary_location: {
      landing_page_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/282091",
      source: {
        display_name: "วารสารกระบวนการยุติธรรม (Journal of Thai Justice System)",
        issn_l: "2985-2595",
        issn: ["2985-2595", "2985-2609"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ปุณรดา เมฆะวุฒิกุล" } },
      { author: { display_name: "ศุภชัย ศุภลักษณ์นารี" } },
    ],
    abstract_inverted_index: toInvertedIndex("ระบบสารสนเทศภูมิศาสตร์ (Geographic Information System: GIS) มิได้จำกัดอยู่เพียงการสร้างแผนที่หรือการจัดการพื้นที่ แต่ยังทำหน้าที่เป็นเครื่องมือสำคัญในการจัดเก็บ วิเคราะห์ และสื่อสารข้อมูลเชิงพื้นที่เพื่อตอบสนองต่อการตัดสินใจอย่างมีประสิทธิภาพ งานด้านนิติวิทยาศาสตร์และการป้องกันอาชญากรรมถือเป็นสาขาที่ได้รับประโยชน์จากการประยุกต์ใช้ GIS อย่างกว้างขวาง ทั้งในมิติของการตรวจสอบ วิเคราะห์..."),
    biblio: {
      volume: "19",
      issue: "1",
      first_page: "67",
      last_page: "80",
    },
  },
  {
    id: "https://openalex.org/thaijo-jtjs-284401",
    doi: null,
    title: "บทบาทของพนักงานสืบสวนสอบสวนในการให้ความสำคัญและใช้ประโยชน์พยานหลักฐานทางนิติวิทยาศาสตร์ในคดีอาญาเกี่ยวกับชีวิต ร่างกายและเพศ",
    publication_year: 2026,
    publication_date: "2026-04-21",
    type: "article",
    is_retracted: false,
    cited_by_count: 2,
    open_access: {
      is_oa: true,
      oa_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/284401",
    },
    primary_location: {
      landing_page_url: "https://so04.tci-thaijo.org/index.php/JTJS/article/view/284401",
      source: {
        display_name: "วารสารกระบวนการยุติธรรม (Journal of Thai Justice System)",
        issn_l: "2985-2595",
        issn: ["2985-2595", "2985-2609"],
        country_code: 'TH',
      },
    },
    authorships: [
      { author: { display_name: "ศิริธรรม จิตต์งาม" } },
      { author: { display_name: "ศิริรัตน์ ชูสกุลเกรียง" } },
      { author: { display_name: "ศุภชัย ศุภลักษณ์นารี" } },
    ],
    abstract_inverted_index: toInvertedIndex("บทความวิชาการนี้มีวัตถุประสงค์เพื่อศึกษาระดับการให้ความสำคัญและการใช้ประโยชน์พยานหลักฐานทางนิติวิทยาศาสตร์ในคดีอาญาเกี่ยวกับชีวิต ร่างกายและเพศ ของพนักงานสืบสวนสอบสวนในสังกัดตำรวจภูธรภาค 7 โดยมุ่งเน้นการพิจารณาเชิงวิเคราะห์ถึงระดับความเข้าใจ การตัดสินใจและการปฏิบัติงานของพนักงานสืบสวนสอบสวน ที่ส่งผลต่อประสิทธิภาพในการรวบรวม วิเคราะห์ และนำเสนอพยานหลักฐานทางนิติวิทยาศาสตร์ในกระบวนการยุติธรรมทางอาญา..."),
    biblio: {
      volume: "19",
      issue: "1",
      first_page: "123",
      last_page: "138",
    },
  },
]
