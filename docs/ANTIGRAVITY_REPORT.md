# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 07:01:00 +0700`
- **Branch**: `main`
- **Base Commit**: `3c43266`
- **Production Build ID**: `20261229235923-3c43266`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved untouched; no mutable `public/version.json` tracked in git.

---

## 1. Summary of Changes

### 1. Google-Style Free-Text Search Box (EN & TH Tabs)
- **`src/components/KeywordSearchBar.tsx`**: Replaced multi-tag (`[tag ×]`, `-exclude`) and `AND / OR` toggle buttons with a single clean Google-style free-text search input supporting space-separated keywords, quoted phrases (`"touch DNA" "direct PCR"`), and natural-language sentences / paper titles in English and Thai.
  - Pressing `Enter` submits immediately, guarded by `e.nativeEvent.isComposing` + `onCompositionStart`/`onCompositionEnd` so Thai mobile IME never triggers premature submission.
  - Added an inline `×` clear button (`data-testid="*-clear-input"`) inside the input when non-empty alongside the primary `ค้นหา` button.
  - Kept concise 1-line placeholder guidance on both EN (`พิมพ์คำค้น เว้นวรรค กลุ่มคำ "touch DNA" หรือประโยค...`) and TH (`พิมพ์คำค้นไทย/อังกฤษ เว้นวรรค หรือประโยค...`) tabs.
- **Smart Chip Appending & Offline Dictionary (`src/utils/keywords.ts`, `src/data/forensicDictionary.ts`)**:
  - Starter chips and collapsed `คลังคำค้น` terms toggle cleanly via `toggleFreeTextTerm` (appending with a single space if absent and removing cleanly if already present, without duplicate appends).
  - Offline auto-suggest matches against the **last word/fragment** being typed (`>= 2` chars) using `extractLastTypingFragment` + `applySuggestionToQuery`, remaining inline on mobile `< 640px` and floating on `sm:`.
  - Preserved up to 4 contextual `ค้นเพิ่ม:` smart-pair chips detected inside free-text queries (including spaceless Thai sentences), 3 clickable `ตัวอย่าง:` space-separated/quoted combos on the empty home state, and the last 5 `ล่าสุด:` recent queries in `localStorage`.
- **Query Normalization & Safe `<mark>` Highlighting (`src/utils/queryBuilder.ts`, `src/utils/highlight.ts`)**:
  - Added `normalizeFreeTextQuery` with an explicit quote-tracking parser that collapses redundant whitespace, normalizes curly quotes, drops empty `""` pairs, and safely strips any stray unmatched double quote so OpenAlex never returns HTTP 400.
  - Added `extractHighlightTerms` to extract quoted phrases and space-separated tokens (`>= 2` chars, ignoring `AND`/`OR`/`NOT`) for safe React `<mark>` rendering in `PaperCard.tsx` (zero `dangerouslySetInnerHTML`).
  - Preserved the collapsible `สูตรคำค้น` panel, newest-first default sort (`publication_date:desc`), zero auto-fetch on initial load, and zero-results recovery buttons.

### 2. Direct ThaiJO Journal Articles & Direct OJS Search Links (Thai Tab)
- **Direct Thai Journals Scope (`src/components/ThaiTab.tsx`, `src/utils/queryBuilder.ts`, `src/types/paper.ts`)**:
  - Added a 2-option scope toggle above Thai OpenAlex results:
    - **`วารสารไทย (ThaiJO / TH)`** *(DEFAULT)* — filters OpenAlex with `primary_location.source.country_code:TH`.
    - **`นักวิจัยไทย (รวมวารสารนอก)`** — filters OpenAlex with `authorships.institutions.country_code:TH`.
  - Kept the 3-button TCI filter (`ทั้งหมด`, `TCI กลุ่ม 1`, `TCI กลุ่ม 2`) and newest-first default sort (`publication_date:desc`).
  - Added a 1-click zero-results recovery button (`ลองค้นใน "นักวิจัยไทย (รวมวารสารนอก)"`) when the default Thai journals scope yields 0 results.
- **ThaiJO Article Link Resolution & Label (`src/utils/url.ts`, `src/components/PaperCard.tsx`)**:
  - Added strict hostname validation `isThaiJoUrl` (`tci-thaijo.org` / `*.tci-thaijo.org`) and updated `resolvePaperUrl` to prefer direct `tci-thaijo.org` article landing URLs.
  - Updated `PaperCard.tsx` to label primary links hosted on `tci-thaijo.org` as **`เปิดบทความ ThaiJO`** (strictly URL-validated with `rel="noopener noreferrer"`).
- **Direct OJS Journal Search Directory & Backup Helpers (`src/data/thaiForensicJournals.ts`, `src/components/ThaiTab.tsx`, `src/utils/url.ts`)**:
  - Upgraded the collapsible **`ค้นตรงในวารสารนิติวิทยาศาสตร์ไทย (ThaiJO)`** directory with `buildThaiJournalSearchUrl`, pointing all 6 direct ThaiJO OJS portals to `<portalBase>/search/search?query=<encodedQuery>` when a query is present and to the journal homepage when empty.
  - Kept compact external backup helpers cleanly below the search bar: **`ค้นรวมทุกวารสาร ThaiJO`** (linking directly to `https://www.tci-thaijo.org/articles?q=<encodedQuery>`), **`ThaiLIS (วิทยานิพนธ์)`**, **`Google Scholar (ไทย)`**, and **`คัดลอกคำค้น`**.

---

## 2. Live OJS Search Endpoint Verification (All 6 Direct ThaiJO Portals)

Tested live on `2026-12-30` with real Thai query `ดีเอ็นเอ` (`%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD`):

| Portal | Verified OJS Search URL Template | HTTP Status | Resolved Live Target | Valid HTML |
| :--- | :--- | :---: | :--- | :---: |
| `forensic` (RPCA) | `https://so02.tci-thaijo.org/index.php/forensic/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=forensic` | Yes (`บทความ \| Thai-Journal Online`) |
| `dmsc` (DMSC Bulletin) | `https://he02.tci-thaijo.org/index.php/dmsc/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=dmsc` | Yes (`บทความ \| Thai-Journal Online`) |
| `SUJST` (SJST — SUT) | `https://ph04.tci-thaijo.org/index.php/SUJST/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=SUJST` | Yes (`บทความ \| Thai-Journal Online`) |
| `ThaiJToxicol` | `https://li01.tci-thaijo.org/index.php/ThaiJToxicol/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=ThaiJToxicol` | Yes (`บทความ \| Thai-Journal Online`) |
| `JTJS` | `https://so04.tci-thaijo.org/index.php/JTJS/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=JTJS` | Yes (`บทความ \| Thai-Journal Online`) |
| `ams` (Arch. Allied Health Sci.) | `https://he01.tci-thaijo.org/index.php/ams/search/search?query=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD&journal_path=ams` | Yes (`บทความ \| Thai-Journal Online`) |
| Global ThaiJO Search | `https://www.tci-thaijo.org/articles?q=<encodedQuery>` | **200** | `https://www.tci-thaijo.org/articles?q=%E0%B8%94%E0%B8%B5%E0%B9%80%E0%B8%AD%E0%B9%87%E0%B8%99%E0%B9%80%E0%B8%AD` | Yes (`บทความ \| Thai-Journal Online`) |

---

## 3. Modified Files

- `src/components/KeywordSearchBar.tsx`
- `src/components/InternationalTab.tsx`
- `src/components/ThaiTab.tsx`
- `src/components/PaperCard.tsx`
- `src/data/forensicDictionary.ts`
- `src/data/thaiForensicJournals.ts`
- `src/types/paper.ts`
- `src/utils/highlight.ts`
- `src/utils/keywords.ts`
- `src/utils/queryBuilder.ts`
- `src/utils/url.ts`
- `src/__tests__/core.test.ts`
- `src/__tests__/searchEngine.test.ts`
- `src/__tests__/uiDeclutter.test.tsx`
- `docs/ANTIGRAVITY_REPORT.md`

---

## 4. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :---: | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 37 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` |
| **Production Build** | `npm run build` | **PASS** | Built in `392ms`; emitted `dist/_headers`, `dist/version.json` (`20261229235923-3c43266`), JS bundle `93.91 kB` gzip |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **50 / 50 passed** across 6 test files (`core`: 18, `searchEngine`: 11, `openalex`: 7, `cacheVersion`: 5, `proxy`: 5, `uiDeclutter`: 4) |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (`0` issues) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Live ThaiJO OJS Verification** | Python HTTP check across all 6 portals + global ThaiJO | **PASS** | **6 / 6 OJS portals + global ThaiJO search** returned `HTTP 200` with valid HTML for `ดีเอ็นเอ` |
| **Playwright E2E (`1440x900`)** | `vite preview` + mocked `/api/openalex` | **PASS** | `0` initial API calls (EN/TH), free-text + quoted search + chip space-append + `Enter` + `<mark>`, no `AND/OR` or tag pills, TH default `primary_location.source.country_code:TH` + toggle + `เปิดบทความ ThaiJO` + 0-results recovery + all 6 OJS URLs updated, header clean (no `ศูนย์ช่วย`, Fingerprint SVG), `footer=0`, `overflowY=visible/visible`, `body=16px`, `title=19px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`390x844`)** | `vite preview` + mocked `/api/openalex` | **PASS** | All functional & layout assertions passed; `footer=0`, `overflowY=visible/visible`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`360x800`)** | `vite preview` + mocked `/api/openalex` | **PASS** | All functional & layout assertions passed; `footer=0`, `overflowY=visible/visible`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |

---

## 5. Security & Deployment Notes
- **Cloudflare Pages Build Settings**: `npm run build` → output directory `dist`.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
