# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-29 23:19:46 +07 (+0700)`
- **Branch**: `main`
- **Base Commit**: `4fc2a63` (release commit created immediately after this report)
- **Production Build ID**: `20261229161743-4fc2a63`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved cleanly; no mutable `public/version.json` tracked in git.

---

## 1. Summary of Changes

### Part A — Targeted Bug & Audit Fixes
1. **Live HTML `<title>` Verification of Direct ThaiJO Portal Links** (`src/data/thaiForensicJournals.ts`):
   - Verified the real HTML `<title>` (not just HTTP status) of all 6 direct ThaiJO portal URLs in `THAI_FORENSIC_JOURNALS`.
   - Confirmed `https://ph04.tci-thaijo.org/index.php/SUJST` genuinely resolves to **`Suranaree Journal of Science and Technology`** (SUT's flagship journal), and all other 5 direct portals match their listed journals accurately (see audit table in Section 4).
2. **Hardened Mobile Frozen-Tab Update Detection** (`src/hooks/useVersionCheck.ts`):
   - Refactored listener wiring into testable `attachVersionCheckListeners()` triggering the throttled `/version.json` check (max once per 60 seconds, skipped when `APP_BUILD_ID === 'dev'`) on:
     - `document` `visibilitychange` (when `visibilityState === 'visible'`),
     - `window` `pageshow` (when `event.persisted === true` for bfcache/frozen mobile tabs), and
     - `window` `focus`.
3. **Explicit Build-Artifact Checks in QA Script** (`scripts/qa_audit.py`):
   - Added `audit_build_artifacts()` confirming (whenever `dist/` exists) that `dist/_headers` includes `/version.json`, `/data/*`, and `/assets/*` cache directives, and `dist/version.json` parses as valid JSON containing a non-empty `buildId`.

### Part B — Search-Engine-First Multi-Keyword Upgrade (EN & TH)
1. **Zero-Auto-Fetch Hero Search Home State** (`src/components/InternationalTab.tsx`, `src/components/ThaiTab.tsx`):
   - Both tabs open to a clean, centered **Hero Search Box** with **0 `/api/openalex` requests on initial mount**.
   - Submitting a search, tapping an Example Combo, or selecting a Recent Search transitions cleanly into the results view with a pinned search bar, compact/mobile-collapsible filter controls, and default newest-first sort (`publication_date:desc` / `ใหม่ล่าสุด → เก่าสุด`).
2. **Reusable Multi-Keyword Tag Search Bar** (`src/components/KeywordSearchBar.tsx`, `src/utils/keywords.ts`):
   - Free typing with `Enter` or `,` (comma) to create removable keyword tags; clicking **ค้นหา** automatically includes any uncommitted input text.
   - Starter chips and the collapsible **คลังคำค้นทั้งหมด (Keyword Bank)** **append (`+`)** / toggle tags without overwriting existing keywords.
   - 2-mode operator toggle: **`ต้องมีครบทุกคำ (AND)`** (default) vs **`มีคำใดคำหนึ่ง (OR)`**.
   - Exclude-term support (`-word`) creates visually distinct `ไม่รวม: word` chips compiled to OpenAlex `NOT` clauses, with an exclude-only validation guard preventing invalid queries.
3. **Zero-API Offline Forensic Dictionary, Smart Pairs, Example Combos & Recent Searches** (`src/data/forensicDictionary.ts`):
   - ~96 curated bilingual EN/TH forensic DNA / shedder / collection / PCR / transfer / wildlife terms (0 API calls, 0 tokens).
   - Accessible `>= 2`-char auto-suggest dropdown (`min-h-[44px]` touch items), contextual `คำที่มักค้นคู่กัน` smart-pair chips (up to 4), 1-click Example Combos on the empty state, and `localStorage` Recent Searches (last 5 per tab with per-item delete & clear all).
4. **Safe Highlighting, EN Recovery & TH Multi-Keyword Adapter** (`src/utils/highlight.ts`, `src/components/HighlightText.tsx`, `src/components/PaperCard.tsx`, `src/utils/queryBuilder.ts`):
   - Safe React `<mark>` highlighting of matched positive terms in titles and abstracts using regex escaping (zero raw HTML injection).
   - EN zero-results smart recovery buttons: **"ลองเปลี่ยนเป็นโหมด OR (มีคำใดคำหนึ่ง)"** and **"ขยายค้นเป็น All Papers"**.
   - TH tab mixes Thai + English tags freely, formats `AND`/`OR`/`-exclude` queries for `ThaiJO`, `ThaiLIS`, `Google Scholar (ไทย)`, and `คัดลอกคำค้น`, displays a gentle tip when `> 3` tags are used in `AND` mode, triggers live OpenAlex TH (`country_code:TH`) + TCI badge results on search, and keeps the collapsible ThaiJO forensic journal directory accessible.

### Bugs Caught & Fixed During QA Audit
- **Lint & QA Check on Highlighter**: Extracted pure `splitHighlightSegments()` into `src/utils/highlight.ts` so `HighlightText.tsx` satisfies `react/only-export-components` with 0 warnings and clean source security scan.
- **Mobile Playwright Overlap (`390x844`)**: On narrow viewports (`< 640px`), the `absolute`-positioned auto-suggest dropdown overlaid the stacked Search submit button while typing. Fixed in `src/components/KeywordSearchBar.tsx` by using inline flow on mobile and floating `sm:absolute` on `>= 640px`.

---

## 2. Modified & Created Files

### Modified
- `scripts/qa_audit.py`
- `src/components/InternationalTab.tsx`
- `src/components/PaperCard.tsx`
- `src/components/ThaiTab.tsx`
- `src/hooks/useVersionCheck.ts`
- `src/utils/queryBuilder.ts`
- `docs/ANTIGRAVITY_REPORT.md`

### Created
- `src/components/HighlightText.tsx`
- `src/components/KeywordSearchBar.tsx`
- `src/data/forensicDictionary.ts`
- `src/utils/highlight.ts`
- `src/utils/keywords.ts`
- `src/__tests__/searchEngine.test.ts`

---

## 3. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :--- | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 36 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` |
| **Production Build** | `npm run build` | **PASS** | Built in `1.05s`; emitted `dist/_headers`, `dist/version.json` (`20261229161743-4fc2a63`), bundle `95.89 kB` gzip |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **43 / 43 passed** (`core.test.ts`: 18, `searchEngine.test.ts`: 8, `openalex.test.ts`: 7, `proxy.test.ts`: 5, `cacheVersion.test.ts`: 5) |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (SCImago Q1–Q4, TCI Journals, Source Security Scan — 0 `VITE_OPENALEX_API_KEY` / raw HTML injection / `eval(` / hardcoded emails, SCImago CSV dry-run, Build Artifacts `dist/_headers` & `dist/version.json`) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + mocked `/api/openalex` | **PASS** | `body=16px`, `title=19px`, 0 auto-fetch on both tabs, multi-keyword + auto-suggest + `-exclude` + `<mark>` highlight, `0` console/page errors, `0` overflow |
| **Playwright E2E (`390x844`)** | `vite preview` + mocked `/api/openalex` | **PASS** | `body=16px`, `title=18px`, 0 auto-fetch on both tabs, multi-keyword + auto-suggest + `-exclude` + `<mark>` highlight, `0` console/page errors, `0` overflow |
| **Playwright E2E (`360x800`)** | `vite preview` + mocked `/api/openalex` | **PASS** | `body=16px`, `title=18px`, 0 auto-fetch on both tabs, multi-keyword + auto-suggest + `-exclude` + `<mark>` highlight, `0` console/page errors, `0` overflow |

---

## 4. Live HTML `<title>` Audit — ThaiJO Forensic Journal Directory (`src/data/thaiForensicJournals.ts`)

### Direct ThaiJO Portal Links (6 / 6 Verified Live)

| ID | Listed Journal Name | Portal URL | HTTP | Verified Live `<title>` | Match |
| :--- | :--- | :--- | :---: | :--- | :---: |
| `jcfs-rpca` | วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์ (รร.นรต.) | `https://so02.tci-thaijo.org/index.php/forensic` | `200` | `วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์` | PASS |
| `dmsc-bulletin` | วารสารกรมวิทยาศาสตร์การแพทย์ | `https://he02.tci-thaijo.org/index.php/dmsc` | `200` | `วารสารกรมวิทยาศาสตร์การแพทย์` | PASS |
| `sjst-sut` | วารสารเทคโนโลยีสุรนารี (SJST — มทส.) | `https://ph04.tci-thaijo.org/index.php/SUJST` | `200` | `Suranaree Journal of Science and Technology` | PASS (Authentic SUT Journal) |
| `thai-j-toxicol` | วารสารพิษวิทยาไทย | `https://li01.tci-thaijo.org/index.php/ThaiJToxicol` | `200` | `Thai Journal of Toxicology` | PASS |
| `jtjs` | วารสารกระบวนการยุติธรรม | `https://so04.tci-thaijo.org/index.php/JTJS` | `200` | `วารสารกระบวนการยุติธรรม` | PASS |
| `arch-ahs` | Archives of Allied Health Sciences (เดิม: วารสารเทคนิคการแพทย์ฯ) | `https://he01.tci-thaijo.org/index.php/ams` | `200` | `Archives of Allied Health Sciences` | PASS |

### Validated `site:tci-thaijo.org` Search Links (3 / 3 Verified Live)

| ID | Listed Journal Name | Link Type | HTTP | Status |
| :--- | :--- | :--- | :---: | :---: |
| `jcfs-mahidol` | วารสารอาชญาวิทยาและนิติวิทยาศาสตร์ (ม.มหิดล) | `site:tci-thaijo.org` Google search | `200` | PASS |
| `thai-j-forensic-med` | วารสารนิติเวชศาสตร์ | `site:tci-thaijo.org` Google search | `200` | PASS |
| `thai-j-genetics` | วารสารพันธุศาสตร์ไทย (Thai Journal of Genetics) | `site:tci-thaijo.org` Google search | `200` | PASS |

---

## 5. Deployment & Security Notes
- **Cloudflare Pages Build Settings**:
  - Build command: `npm run build`
  - Build output directory: `dist`
  - Server-side Function secret (optional, never exposed to client): `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) configured in Cloudflare Pages Environment Variables for `functions/api/openalex.ts`.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
