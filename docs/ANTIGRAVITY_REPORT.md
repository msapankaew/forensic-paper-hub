# Antigravity Verification & UI/UX Upgrade Report

- **Timestamp (Asia/Bangkok)**: `2026-12-29 22:57:23 +07 (+0700)`
- **Branch**: `main`
- **Base Commit**: `7d834b2` (synced cleanly via `git pull --rebase origin main`; `.github/workflows/sync-drive-report.yml` preserved)
- **Release Scope**: Mobile Typography Upgrade, Newest-First Default Sorting, Redesigned 3-Step Thai Tab, Expanded OpenAlex-Verified Thai Forensic & SUT Journals + ThaiJO Directory, `Forensic Lab, SUT` Branding, and Eye-Friendly Forensic Yellow & Black Theme

---

## 1. Summary of Changes

1. **Mobile-Friendly Typography (`index.html`, `src/index.css`, all components)**
   - Loaded `Noto Sans Thai` + `Sarabun` + `Inter` + `JetBrains Mono` with safe system fallbacks.
   - Set base body typography to `16px` (`text-base leading-relaxed`, line-height `1.625`), paper card titles to `18px–19px` (`text-lg sm:text-[19px] font-semibold leading-snug`), and all metadata, filter labels, chips, badges, and buttons to `14px–15px` (`text-sm` to `text-[15px]`) — eliminating `text-xs` / `text-[11px]` / `text-[10px]` across readable UI text.
   - Ensured comfortable `min-h-[44px]` touch targets on tabs, buttons, search bars, and filter controls with `0` horizontal overflow down to `360x800`.

2. **Default Sort Order: Newest to Oldest (`publication_date:desc`)**
   - Updated both `InternationalTab.tsx` and `ThaiTab.tsx` (and `buildThaiOpenAlexQuery`) to default to **`ใหม่ล่าสุด → เก่าสุด`** (`publication_date:desc`), while retaining `ความเกี่ยวข้อง (Relevance)` and `อ้างอิงสูงสุด (Most Cited)` in the sort dropdown.

3. **Redesigned Thai Papers Tab (`src/components/ThaiTab.tsx`)**
   - Reorganized into a clean linear 3-step flow:
     1. Search box + 6 clean topic pills — clicking a topic expands **only** that active topic's 4–6 Thai/transliterated keyword chips (never dumping 30+ chips at once).
     2. Compact External Search Bar directly below with large buttons (`ค้นใน ThaiJO`, `ค้นใน ThaiLIS (วิทยานิพนธ์)`, `Google Scholar (ไทย)`, `คัดลอกคำค้น`) + concise 1-line ThaiLIS library access note.
     3. Collapsible **"รวมลิงก์วารสารนิติวิทยาศาสตร์ไทยบน ThaiJO"** directory (`src/data/thaiForensicJournals.ts`) + live **OpenAlex TH** (`country_code:TH`) feed sorted newest-first with 3-button TCI filter (`ทั้งหมด`, `TCI กลุ่ม 1`, `TCI กลุ่ม 2`).

4. **Expanded Thai Forensic, Medical Science & SUT Journals Database**
   - Added **8 newly verified** Thai journals (all resolved `HTTP 200` on live OpenAlex Sources API) to `public/data/tci_journals.json`, expanding it from `21` -> **`29` live OpenAlex-verified Thai journals**.
   - Created `src/data/thaiForensicJournals.ts` with 9 validated `https://` ThaiJO portal/search links covering both OpenAlex-indexed forensic/SUT journals and Thai-language forensic journals not indexed by ISSN on OpenAlex.

5. **Header Branding & Eye-Friendly Forensic Yellow & Black Theme (`src/App.tsx`, `public/favicon.svg`, components)**
   - Header displays **`Forensic Lab, SUT`** (warm gold `#FACC15` eyebrow) and **`Forensic Paper Hub`** (`<h1>` white) on Deep Forensic Charcoal (`#18181B`) with an amber accent border (`border-b-4 border-amber-500`), paired with a warm soft off-white page surface (`#FAFAF8`) and crisp white cards.
   - Harmonized high-contrast WCAG AA+ badges: `Q1` (`bg-zinc-900 text-amber-300`), `Q2` (`bg-amber-100 text-amber-950`), `Q3` (`bg-stone-200 text-stone-900`), `Q4` (`bg-slate-100 text-slate-700`), `TCI กลุ่ม 1` (`bg-amber-100 text-zinc-900`), `TCI กลุ่ม 2` (`bg-stone-200 text-stone-900`).

### Modified & Created Files
- `index.html` (modified)
- `public/favicon.svg` (modified)
- `public/data/tci_journals.json` (modified — expanded to 29 verified Thai journals)
- `src/data/thaiForensicJournals.ts` (created — 9 curated ThaiJO forensic/SUT directory links)
- `src/index.css` (modified)
- `src/App.tsx` (modified)
- `src/components/InternationalTab.tsx` (modified)
- `src/components/ThaiTab.tsx` (modified)
- `src/components/PaperCard.tsx` (modified)
- `src/components/PrivacyBanner.tsx` (modified)
- `src/components/ErrorState.tsx` (modified)
- `src/components/LoadingSkeleton.tsx` (modified)
- `src/utils/queryBuilder.ts` (modified)
- `src/__tests__/core.test.ts` (modified)
- `docs/ANTIGRAVITY_REPORT.md` (updated)

---

## 2. Verification Gate Results

| Gate | Command | Status | Exact Result |
| :--- | :--- | :---: | :--- |
| Linter | `npm run lint` | PASS | `0 warnings, 0 errors` (26 files, 116 rules) |
| TypeScript | `npx tsc --noEmit` & `npx tsc -p tsconfig.app.json --noEmit` | PASS | `0 errors` (`src/` and `functions/`) |
| Production Build | `npm run build` | PASS | Built in `1.47s` (`dist/assets/index-*.js`: `88.64 kB` gzip) |
| Unit Tests | `npm run test` | PASS | `30 / 30 tests passed` (`proxy.test.ts`: 5, `openalex.test.ts`: 7, `core.test.ts`: 18) |
| Data & Security QA | `python3 scripts/qa_audit.py` | PASS | `4 / 4 suites passed` (`0` issues; `0` occurrences of `VITE_OPENALEX_API_KEY` or secrets in `src/`) |
| Live ISSN & `issn_l` Audit | `python3 scripts/verify_issns.py --strict` | PASS | `61 / 61 journals verified live` (SCImago `32/32`, TCI `29/29`, `diffs=0`, `unmatched=0`) |
| Playwright E2E (`1440x900`) | Desktop viewport against `vite preview` | PASS | `body=16px`, `title=19px`, `0` console errors, `0` page errors, `0` overflow, SUT header, newest-first sort, ThaiJO directory verified |
| Playwright E2E (`390x844`) | Mobile viewport against `vite preview` | PASS | `body=16px`, `title=18px`, `0` console errors, `0` page errors, `0` overflow, SUT header, newest-first sort, single-topic Thai chips & directory verified |
| Playwright E2E (`360x800`) | Compact mobile viewport against `vite preview` | PASS | `body=16px`, `title=18px`, `0` console errors, `0` page errors, `0` overflow, SUT header, newest-first sort, single-topic Thai chips & directory verified |

---

## 3. Newly Added Thai Journals: OpenAlex-Verified vs ThaiJO Direct Directory

### A. Newly Verified on Live OpenAlex Sources API (`HTTP 200` — Added to `public/data/tci_journals.json`)

| # | Journal Title | Canonical `issn_l` | Normalized ISSNs | OpenAlex Works | Assigned Tier |
| :-: | :--- | :---: | :--- | :-: | :---: |
| 1 | Suranaree Journal of Science and Technology (SJST) | `0858-849X` | `0858849X`, `25870009` | `671` | TCI กลุ่ม 1 |
| 2 | Journal of Criminology and Forensic Science (วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ — รร.นรต.) | `2408-2430` | `24082430`, `26730588` | `244` | TCI กลุ่ม 1 |
| 3 | Bulletin of the Department of Medical Sciences (วารสารกรมวิทยาศาสตร์การแพทย์) | `3057-1286` | `30571286`, `30571308` | `448` | TCI กลุ่ม 1 |
| 4 | Archives of Allied Health Sciences (formerly Journal of Medical Technology and Physical Therapy) | `2730-2008` | `27302008` | `703` | TCI กลุ่ม 1 |
| 5 | Journal of Thai Justice System (วารสารกระบวนการยุติธรรม) | `2985-2595` | `29852595`, `29852609` | `431` | TCI กลุ่ม 1 |
| 6 | Thai Science and Technology Journal (TSTJ — มหาวิทยาลัยธรรมศาสตร์) | `3027-6357` | `30276357`, `30276365` | `1,296` | TCI กลุ่ม 2 |
| 7 | Thai Journal of Toxicology (วารสารพิษวิทยาไทย) | `0857-264X` | `0857264X`, `26976307` | `238` | TCI กลุ่ม 2 |
| 8 | Journal of Science and Technology Mahasarakham University (วารสารวิทยาศาสตร์และเทคโนโลยี มมส.) | `1686-9664` | `16869664`, `29852617`, `29852625` | `694` | TCI กลุ่ม 2 |

*(Note: **Science & Technology Asia** (`2586-9027`, 1,256 works) and **Srinakharinwirot University Journal of Sciences and Technology / วารสารวิทยาศาสตร์ มศว** (`2985-2641`, 462 works) were already verified live in `public/data/tci_journals.json` from the previous audit.)*

### B. Placed in ThaiJO Direct Directory Only (`src/data/thaiForensicJournals.ts` — Not Indexed by ISSN on OpenAlex)

| # | Journal Title | Placement Rationale |
| :-: | :--- | :--- |
| 1 | วารสารอาชญาวิทยาและนิติวิทยาศาสตร์ (ม.มหิดล) | Not indexed with active OpenAlex source ISSN; linked via validated `site:tci-thaijo.org` search |
| 2 | วารสารนิติเวชศาสตร์ (Thai Journal of Forensic Medicine) | Not indexed with active OpenAlex source ISSN; linked via validated `site:tci-thaijo.org` search |
| 3 | วารสารพันธุศาสตร์ไทย (Thai Journal of Genetics) | Previous ISSNs (`1906-9294`, `2539-5904`) returned HTTP 404 on OpenAlex; linked via validated `site:tci-thaijo.org` search |

*(The ThaiJO Direct Directory in `src/data/thaiForensicJournals.ts` also includes direct official ThaiJO portal links to the 6 core OpenAlex-verified forensic/SUT journals: JCFS RPCA, Bulletin of the Dept. of Medical Sciences, Suranaree Journal of Science and Technology, Thai Journal of Toxicology, Journal of Thai Justice System, and Archives of Allied Health Sciences.)*
