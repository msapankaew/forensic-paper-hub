# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 17:30:37 +0700`
- **Branch**: `main`
- **Base Commit**: `cd4fbc4`
- **Production Build ID**: `20261230102646-cd4fbc4`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved untouched; `public/_headers`, `dist/version.json`, and `useVersionCheck` preserved; no mutable `public/version.json` tracked in git.

---

## 1. Root Cause Confirmed & Permanent Fix (Thai Daily Picks Off-Topic Noise & 3+2 Composition)

### Confirmed Production Root Cause (`Commit cd4fbc4`)
Live verification of `https://forensic-paper-hub.pages.dev` confirmed HTTP 429 was resolved, but exposed a critical relevance defect in **เปเปอร์ไทยแนะนำ (5)**:
- All 5 Thai daily picks were off-topic English biology/engineering papers (**4 fungal taxonomy papers from `Mycosphere`** and **1 `Lignocellulosic Biomass` paper from `Applied Science and Engineering Progress`**), all mislabeled with the fallback `นิติวิทยาศาสตร์` track.
- The prior TH query `search=forensic OR DNA OR toxicology` matched fungal DNA phylogeny in high-citation Thailand-registered mycology journals (`Mycosphere`), and `src/utils/dailyRanking.ts` had neither a strict forensic-relevance gate nor a Thai-language ThaiJO quota.

### Permanent Fixes Implemented

1. **Strict Forensic Relevance Gate & Anti-Noise Filter (`src/utils/dailyRanking.ts`)**:
   - Added pure `isForensicRelevant(work, scimagoIndex?)` and `hasThaiScript(text)` (`/[ก-๙]/`), applied inside `rankDailyCandidates()` **before** scoring or track assignment so irrelevant papers are rejected outright and never receive a misleading fallback track label.
   - **Hard Noise Exclusions** (unless title explicitly contains `forensic`, `นิติวิทยา`, `นิติเวช`, or `อาชญาวิทยา`): rejects `Mycosphere`, `fungal`, `fungi`, `mycology`, `phylogenomics`, `Sordariomycetes`, `novel species`, `lignocellulosic`, `biomass`, `bioproducts`, `botany`, `agronomy`, `crop`, `aquaculture`, and `fishery`.
   - **Required Forensic Signal**: passes only papers in core forensic/criminology/toxicology journals (`2408-2430`, `0857-264X`, `2985-2595`, or SCImago `isCoreForensic: true`) OR whose title, abstract, or topics contain explicit forensic, legal-medicine, toxicology, or crime-evidence terms in English or Thai.

2. **Exact "3 Thai-Language (ThaiJO/TCI) + 2 Other Interesting Thai Forensic" Composition (`src/utils/dailyRanking.ts`, `src/data/thaijoDailyPool.ts`, `src/data/dailyPicksFallback.ts`, `functions/api/daily-picks.ts`, `src/services/dailyPicks.ts`, `src/components/DailyPicksTab.tsx`)**:
   - Added `selectThaiDailyPicks()` guaranteeing **5 forensic-relevant Thai picks** structured deterministically by `Asia/Bangkok` date (zero `Math.random()`):
     - **Slots 1–3 (`langBucket: 'th-thaijo'`)**: Thai-language (`hasThaiScript(title)`) forensic articles from ThaiJO/TCI, merging live OpenAlex ThaiJO ISSN hits with the live-verified **23-article Thai-language ThaiJO database** (`src/data/thaijoDailyPool.ts`), deduplicated strictly by ID, DOI, URL, and title, tagged `ภาษาไทย · ThaiJO · TCI กลุ่ม 1/2`, with direct `เปิดบทความ ThaiJO` links.
     - **Slots 4–5 (`langBucket: 'th-other'`)**: 2 other interesting forensic-relevant Thai papers from live OpenAlex (`search=forensic` + `authorships.institutions.country_code:TH`), excluding slots 1–3, falling back to **8 live-verified Thai-authored Q1–Q2 forensic papers** (`DAILY_PICKS_FALLBACK_TH_OTHER_WORKS`) only if live OpenAlex fails or returns `< 2`, tagged `งานวิจัยไทย · Q1/Q2` or `วารสารไทย · TCI กลุ่ม 1/2`.
   - Added subtle mix subtitle under `เปเปอร์ไทยแนะนำ (5)` in `DailyPicksTab.tsx`: `ภาษาไทยจาก ThaiJO 3 เรื่อง · งานวิจัยไทยน่าสนใจ 2 เรื่อง`.

3. **Zero Boolean Operators on Every Upstream OpenAlex Call + `dp-v3` Edge Cache (`functions/api/daily-picks.ts`, `src/utils/dailyRanking.ts`)**:
   - Bumped `CACHE_VERSION` from `'dp-v2'` to **`'dp-v3'`** so Cloudflare Edge immediately invalidates cached off-topic fungal picks and serves the new 3+2 forensic picks.
   - Retained sequential fetching (`250ms` gap, `maxInFlight = 1`, 1 retry with `1000ms` backoff on HTTP 429/503) and upgraded all 3 upstream queries to **0 boolean operators**:

   | Pool | `search=` Parameter | Boolean Ops (`OR`/`AND`/`NOT`) | `filter=` Scope | Sort |
   | :--- | :--- | :---: | :--- | :--- |
   | **EN Core-ISSN Pool** | *(omitted — filter-only)* | **0** | `primary_location.source.issn:<32 core issn_l>,type:article|review,is_retracted:false,from_publication_date:2021-01-01` | `cited_by_count:desc` |
   | **TH ThaiJO ISSN Pool** | *(omitted — filter-only)* | **0** | `primary_location.source.issn:2408-2430|3057-1286|0857-264X|2985-2595|0125-152X|2730-2008,type:article|review,is_retracted:false,from_publication_date:2018-01-01` | `publication_date:desc` |
   | **TH Other Forensic Pool** | `forensic` | **0** | `authorships.institutions.country_code:TH,type:article|review,is_retracted:false,from_publication_date:2020-01-01` | `cited_by_count:desc` |

---

## 2. Modified & Added Files

- `src/types/paper.ts`
- `src/utils/dailyRanking.ts`
- `src/data/thaijoDailyPool.ts` *(new — 23 live-verified Thai-language ThaiJO forensic articles)*
- `src/data/dailyPicksFallback.ts`
- `functions/api/daily-picks.ts`
- `src/services/dailyPicks.ts`
- `src/components/DailyPicksTab.tsx`
- `src/__tests__/dailyPicks.test.ts`
- `docs/ANTIGRAVITY_REPORT.md`

---

## 3. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :---: | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 44 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App + Functions)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` (covers `src/` + `functions/`) |
| **Production Build** | `npm run build` | **PASS** | Built in `840ms`; emitted `dist/_headers`, `dist/version.json` (`20261230102646-cd4fbc4`), JS bundle `117.80 kB` gzip |
| **Cloudflare Functions Bundle** | Vite SSR/ESM bundle check on `functions/api/daily-picks.ts` & `functions/api/openalex.ts` | **PASS** | Both Pages Functions bundle cleanly with `0` errors |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **76 / 76 passed** across 7 test files (`dailyPicks`: 19, `core`: 18, `searchEngine`: 13, `uiDeclutter`: 8, `openalex`: 8, `proxy`: 5, `cacheVersion`: 5) — explicitly verifies rejection of `Mycosphere` & `Lignocellulosic Biomass`, exact 3 Thai-script ThaiJO + 2 other Thai forensic picks from `selectThaiDailyPicks()`, deterministic daily rotation with zero `Math.random()`, `0` boolean operators on all 3 upstream URLs, and `dp-v3` cache key |
| **Live ThaiJO Article Audit** | Python live verifier on `src/data/thaijoDailyPool.ts` | **PASS** | **23 / 23 articles verified live** (`HTTP 200` on official `tci-thaijo.org` portals + live HTML `<title>` & OJS Thai title metadata match; full table below) |
| **Live Fallback DOI Audit** | Python live verifier on `src/data/dailyPicksFallback.ts` | **PASS** | **20 / 20 DOIs verified live** via `doi.org/api/handles` (`responseCode=1`; 12 EN Q1–Q2 + 8 Thai-authored Q1–Q2 forensic papers) |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (`0` issues; zero secrets or `VITE_OPENALEX_API_KEY`) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + real `handleDailyPicks()` output with injected `Mycosphere` noise | **PASS** | 5 EN + 5 TH rendered (`3` Thai-script titles with `เปิดบทความ ThaiJO` + `2` Q1 Thai forensic papers; `0` Mycosphere/biomass noise; subtitle verified); `footer=0`, `body=16px`, `title=19px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`390x844` touch)** | `vite preview` + touch `.tap()` + real `handleDailyPicks()` output | **PASS** | All 3+2 Thai forensic & filter checks passed; `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`360x800` touch)** | `vite preview` + touch `.tap()` + real `handleDailyPicks()` output | **PASS** | All 3+2 Thai forensic & filter checks passed; `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |

---

## 4. Live ThaiJO Article Verification Table (`src/data/thaijoDailyPool.ts` — 23/23 Verified HTTP 200)

| # | Year | Journal | Thai Title | Live URL | HTTP | Live HTML `<title>` Verified |
| :-: | :-: | :--- | :--- | :--- | :-: | :--- |
| 1 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การตรวจสอบความถูกต้องของวิธีวิเคราะห์ปริมาณ 11-นอร์-เดลตา-9-เตตราไฮโดรแคนนาบินอล-9-คาร์บอกซิลิก แอซิด ในปัสสาวะ สำหรับงานตรวจพิสูจน์ด้านนิติวิทยาศาสตร์ โดยเทคนิคลิควิดโครมาโทกราฟี-แมสสเปกโตรเมตรี | https://so02.tci-thaijo.org/index.php/forensic/article/view/283069 | `200` | PASS (`การตรวจสอบความถูกต้องของวิธีวิเคราะห์ปริมาณ 11-นอร์-เดลตา-9-เตตราไฮโด...`) |
| 2 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การจำแนกรุ่นอาวุธปืนพกกึ่งอัตโนมัติขนาด 9x19 มิลลิเมตร จากลักษณะจำแนกกลุ่มบนจานท้ายปลอกกระสุนปืนโดยการวิเคราะห์ภาพและแบบจำลองต้นไม้ตัดสินใจเชิงกฎ | https://so02.tci-thaijo.org/index.php/forensic/article/view/285266 | `200` | PASS (`การจำแนกรุ่นอาวุธปืนพกกึ่งอัตโนมัติขนาด 9x19 มิลลิเมตร จากลักษณะจำแนก...`) |
| 3 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | แนวทางการเก็บพยานหลักฐานอิเล็กทรอนิกส์ประเภทคลาวด์ดิจิทัล | https://so02.tci-thaijo.org/index.php/forensic/article/view/280988 | `200` | PASS (`แนวทางการเก็บพยานหลักฐานอิเล็กทรอนิกส์ประเภทคลาวด์ดิจิทัล \| วารสารวิช...`) |
| 4 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การบริหารองค์ความรู้สำหรับงานชันสูตรพลิกศพ: การทบทวนวรรณกรรมเชิงระบบ และนัยต่อการพัฒนาเจ้าพนักงานตรวจหลักฐานทางคดีของไทย | https://so02.tci-thaijo.org/index.php/forensic/article/view/289126 | `200` | PASS (`การบริหารองค์ความรู้สำหรับงานชันสูตรพลิกศพ: การทบทวนวรรณกรรมเชิงระบบ ...`) |
| 5 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การวิเคราะห์ร่องรอยทางเข้าของปืนกึ่งออโตเมติกขนาด 9 มม. รุ่นกล็อก 19 เมื่อทะลุผ่านโลหะที่มุมแตกต่างกัน | https://so02.tci-thaijo.org/index.php/forensic/article/view/276376 | `200` | PASS (`การวิเคราะห์ร่องรอยทางเข้าของปืนกึ่งออโตเมติกขนาด 9 มม. รุ่นกล็อก 19 ...`) |
| 6 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การค้นคืนภาพระบุศพนิรนามที่รายงานจากภาพถ่ายบัตรประชาชนโดยใช้การจดจำใบหน้า | https://so02.tci-thaijo.org/index.php/forensic/article/view/281219 | `200` | PASS (`การค้นคืนภาพระบุศพนิรนามที่รายงานจากภาพถ่ายบัตรประชาชนโดยใช้การจดจำใบ...`) |
| 7 | 2026 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การศึกษาการคงอยู่ของรอยลายนิ้วมือแฝงบนถุงพลาสติกดำด้วยโรดามีน-6จี | https://so02.tci-thaijo.org/index.php/forensic/article/view/279492 | `200` | PASS (`การศึกษาการคงอยู่ของรอยลายนิ้วมือแฝงบนถุงพลาสติกดำด้วยโรดามีน-6จี \| ว...`) |
| 8 | 2025 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | ภาพรวมการพัฒนาวิธีในการตรวจหาลายนิ้วมือในทางนิติวิทยาศาสตร์ | https://so02.tci-thaijo.org/index.php/forensic/article/view/271292 | `200` | PASS (`ภาพรวมการพัฒนาวิธีในการตรวจหาลายนิ้วมือในทางนิติวิทยาศาสตร์ \| วารสารว...`) |
| 9 | 2025 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การตรวจพิสูจน์พันธุกรรมสำหรับใช้ติดตามและตรวจสอบแหล่งที่มาของสัตว์ป่าของกลาง | https://so02.tci-thaijo.org/index.php/forensic/article/view/272923 | `200` | PASS (`การตรวจพิสูจน์พันธุกรรมสำหรับใช้ติดตามและตรวจสอบแหล่งที่มาของสัตว์ป่า...`) |
| 10 | 2025 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การประยุกต์ใช้คลื่นเทระเฮิรตซ์ในงานนิติวิทยาศาสตร์: ความก้าวหน้า ความท้าทาย และแนวโน้มในอนาคต | https://so02.tci-thaijo.org/index.php/forensic/article/view/272166 | `200` | PASS (`การประยุกต์ใช้คลื่นเทระเฮิรตซ์ในงานนิติวิทยาศาสตร์: ความก้าวหน้า ความ...`) |
| 11 | 2025 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การศึกษาปริมาณธาตุองค์ประกอบและสัณฐานของอนุภาคเขม่าดินปืนอาวุธปืนยาวที่เกิดจากการเหนี่ยวไกด้วยนิ้วเท้าโดยเทคนิคกล้องจุลทรรศน์อิเล็กตรอนแบบส่องกราด | https://so02.tci-thaijo.org/index.php/forensic/article/view/271403 | `200` | PASS (`การศึกษาปริมาณธาตุองค์ประกอบและสัณฐานของอนุภาคเขม่าดินปืนอาวุธปืนยาวท...`) |
| 12 | 2024 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การได้มาซึ่งพยานหลักฐานทางนิติวิทยาศาสตร์ในชั้นสอบสวนในความผิดเกี่ยวกับเพศ | https://so02.tci-thaijo.org/index.php/forensic/article/view/268812 | `200` | PASS (`การได้มาซึ่งพยานหลักฐานทางนิติวิทยาศาสตร์ในชั้นสอบสวนในความผิดเกี่ยวก...`) |
| 13 | 2020 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | แนวทางการนำไมโครไบโอมมาใช้ในงานด้านนิติวิทยาศาสตร์ | https://so02.tci-thaijo.org/index.php/forensic/article/view/240216 | `200` | PASS (`แนวทางการนำไมโครไบโอมมาใช้ในงานด้านนิติวิทยาศาสตร์ \| วารสารวิชาการอาช...`) |
| 14 | 2020 | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ | การปรากฏขึ้นของลายนิ้วมือแฝงบนแผ่นโลหะอลูมิเนียมที่ระยะเวลาต่างกัน โดยวิธีปัดผงฝุ่นดำ | https://so02.tci-thaijo.org/index.php/forensic/article/view/187555 | `200` | PASS (`การปรากฏขึ้นของลายนิ้วมือแฝงบนแผ่นโลหะอลูมิเนียมที่ระยะเวลาต่างกัน โด...`) |
| 15 | 2026 | วารสารกรมวิทยาศาสตร์การแพทย์ | การพัฒนาวิธีสกัดดีเอ็นเอจากกระดาษซับเลือดแห้งเพื่อการตรวจทางพันธุกรรม | https://he02.tci-thaijo.org/index.php/dmsc/article/view/280051 | `200` | PASS (`การพัฒนาวิธีสกัดดีเอ็นเอจากกระดาษซับเลือดแห้งเพื่อการตรวจทางพันธุกรรม...`) |
| 16 | 2026 | วารสารกรมวิทยาศาสตร์การแพทย์ | การพัฒนาห้องปฏิบัติการการตรวจวัตถุพยานในคดีความผิดทางเพศ: กรณีศึกษาศูนย์วิทยาศาสตร์การแพทย์ที่ 10 อุบลราชธานี | https://he02.tci-thaijo.org/index.php/dmsc/article/view/278652 | `200` | PASS (`การพัฒนาห้องปฏิบัติการการตรวจวัตถุพยานในคดีความผิดทางเพศ: กรณีศึกษาศู...`) |
| 17 | 2025 | วารสารกรมวิทยาศาสตร์การแพทย์ | การเก็บรักษาดีเอ็นเอและอาร์เอ็นเอ เพื่อการวินิจฉัยทางชีวโมเลกุล | https://he02.tci-thaijo.org/index.php/dmsc/article/view/273305 | `200` | PASS (`การเก็บรักษาดีเอ็นเอและอาร์เอ็นเอ เพื่อการวินิจฉัยทางชีวโมเลกุล: การเ...`) |
| 18 | 2025 | วารสารพิษวิทยาไทย | การศึกษาการก่อกลายพันธุ์ของสารสกัดกึ่งสังเคราะห์จากกระท่อม (7-Hydroxymitragynine) โดยใช้แบคทีเรีย Salmonella typhimurium และ Escherichia coli (WP2 uvrA) ด้วยวิธีทดสอบเอมส์ | https://li01.tci-thaijo.org/index.php/ThaiJToxicol/article/view/268224 | `200` | PASS (`Mutagenicity Study of Semi-Synthetic 7-Hydroxymitragynine from Mitrag...`) |
| 19 | 2026 | วารสารกระบวนการยุติธรรม | การศึกษาผลสัมฤทธิ์การตรวจสารพันธุกรรม (DNA) เพื่อพิสูจน์ความเป็นคนไทย ตามหลักสายโลหิตในพื้นที่จังหวัดระนอง | https://so04.tci-thaijo.org/index.php/JTJS/article/view/283430 | `200` | PASS (`การศึกษาผลสัมฤทธิ์การตรวจสารพันธุกรรม (DNA) เพื่อพิสูจน์ความเป็นคนไทย...`) |
| 20 | 2026 | วารสารกระบวนการยุติธรรม | ประโยชน์ของการจำลองใบหน้าบุคคลจากกะโหลกศีรษะแบบยิ้มเห็นฟันต่อการช่วยจดจำใบหน้าในงานพิสูจน์ศพนิรนามที่เป็นโครงกระดูก | https://so04.tci-thaijo.org/index.php/JTJS/article/view/283625 | `200` | PASS (`ประโยชน์ของการจำลองใบหน้าบุคคลจากกะโหลกศีรษะแบบยิ้มเห็นฟันต่อการช่วยจ...`) |
| 21 | 2026 | วารสารกระบวนการยุติธรรม | ความสำคัญของการถ่ายภาพในงานนิติมานุษยวิทยา: จากศพนิรนามสู่การไขปริศนาซากโครงกระดูก | https://so04.tci-thaijo.org/index.php/JTJS/article/view/285230 | `200` | PASS (`ความสำคัญของการถ่ายภาพในงานนิติมานุษยวิทยา: จากศพนิรนามสู่การไขปริศนา...`) |
| 22 | 2026 | วารสารกระบวนการยุติธรรม | การใช้ระบบภูมิศาสตร์สารสนเทศเพื่องานด้านนิติวิทยาศาสตร์และการป้องกันอาชญากรรม | https://so04.tci-thaijo.org/index.php/JTJS/article/view/282091 | `200` | PASS (`การใช้ระบบภูมิศาสตร์สารสนเทศเพื่องานด้านนิติวิทยาศาสตร์และการป้องกันอ...`) |
| 23 | 2026 | วารสารกระบวนการยุติธรรม | บทบาทของพนักงานสืบสวนสอบสวนในการให้ความสำคัญและใช้ประโยชน์พยานหลักฐานทางนิติวิทยาศาสตร์ในคดีอาญาเกี่ยวกับชีวิต ร่างกายและเพศ | https://so04.tci-thaijo.org/index.php/JTJS/article/view/284401 | `200` | PASS (`บทบาทของพนักงานสืบสวนสอบสวนในการให้ความสำคัญและใช้ประโยชน์พยานหลักฐาน...`) |

---

## 5. Security & Deployment Notes
- **Cloudflare Pages Build Settings**: `npm run build` → output directory `dist`; Functions directory `functions/` (serves `/api/daily-picks` with `dp-v3` cache key and `/api/openalex`).
- **Environment Secrets**: Server-side Cloudflare Pages Secret `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) only; zero client-side API keys.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
