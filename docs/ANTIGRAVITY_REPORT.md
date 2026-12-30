# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 15:13:58 +0700`
- **Branch**: `main`
- **Base Commit**: `306299a`
- **Production Build ID**: `20261230081146-306299a`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved untouched; `public/_headers`, `dist/version.json`, and `useVersionCheck` preserved; no mutable `public/version.json` tracked in git.

---

## 1. Feature Summary — Daily Curated Picks (`แนะนำวันนี้`)

Added a new default first tab **`แนะนำวันนี้` (Daily Curated Picks)** displaying **5 curated English forensic papers + 5 curated Thai forensic papers**, selected by a strictly non-random Interest Scoring Algorithm (ZERO `Math.random()`), rotating deterministically every midnight in `Asia/Bangkok` time and cached at the Cloudflare Edge for 24 hours.

### Key Architectural Additions

1. **Non-Random Interest Scoring Engine (`src/utils/dailyRanking.ts`)**:
   - **Strict Eligibility Filtering (`isEligibleDailyWork`)**: Permits only `article` and `review` works (`is_retracted !== true`, non-empty title, valid safe landing URL or DOI). Excludes errata, editorials, letters, paratext, retracted records, and duplicates (strict deduplication by OpenAlex work ID and normalized DOI).
   - **Transparent Interest Score (`scorePaperForDailyPick`)**:
     - **Journal Quality**: EN `Q1 (+40)`, `Q2 (+30)`, `Q3 (+20)`, `Q4 (+10)`, `isCoreForensic (+15)`; TH `TCI กลุ่ม 1 (+35)`, `TCI กลุ่ม 2 (+25)`, `isThaiJoUrl (+15)` (with SCImago fallback scoring for Thai-affiliated international backfill papers).
     - **Citation Velocity**: `ageYears = Math.max(0.5, currentYear - publicationYear + 0.5)`, `Math.min(30, Math.round((citedByCount / ageYears) * 3))` (EN max 30, TH max 25).
     - **Recency Bonus**: `<= 1 yr (+20)`, `<= 2 yrs (+16)`, `<= 3 yrs (+12)`, `<= 5 yrs (+6)` (TH up to 7 yrs `+3`).
     - **Readability & Access Bonus**: Abstract present (`+12`), Open Access or direct ThaiJO URL (`+8`), Review article (`+6`).
   - **Deterministic Daily Rotation + Topic Diversity (`selectDailyCuratedPicks`)**:
     - Computes deterministic sequential `dayIndex` from the `Asia/Bangkok` date (`YYYY-MM-DD`).
     - Classifies each paper across the 6 Forensic Lab tracks (`Shedder Status`, `Touch DNA`, `Latent DNA Visualization`, `Direct PCR / Collection`, `DNA Transfer & Persistence`, `Forensic Genetics`), builds a topic-diverse round-robin queue over the high-scoring top pool (protected by a relative quality floor so low-scoring tail items never displace strong picks), and steps deterministically each day without repeating the same 5 picks on consecutive days.
     - Attaches concise Thai `highlightReason` badges (e.g., `Q1 · อ้างอิงไวในงานใหม่`, `TCI กลุ่ม 1 · บทความ ThaiJO`, `นักวิจัยไทย · Q1`) and clickable `matchedKeyword` search tags.
   - **Thai 5-Paper Backfill Guarantee**: Prioritizes Thailand-published journals (`primary_location.source.country_code:TH`) and automatically fills any remaining slots below 5 from top-scored Thai-affiliated forensic papers (`authorships.institutions.country_code:TH`) clearly tagged `นักวิจัยไทย`.

2. **Cloudflare Pages Function (`/api/daily-picks`, `functions/api/daily-picks.ts`)**:
   - GET-only (`405 Method Not Allowed` with `Allow: GET` and `Cache-Control: no-store` for non-GET).
   - Reads server-side `OPENALEX_API_KEY` and optional `OPENALEX_MAILTO` without ever exposing them in responses, logs, or cache keys.
   - Checks Cloudflare Edge Cache (`caches.default`) with secret-free key (`CACHE_VERSION = 'dp-v1'` + Bangkok `YYYY-MM-DD`) and 24-hour TTL (`Cache-Control: public, max-age=86400`).
   - Uses compact OpenAlex `select=` projection, imports bundled SCImago (`public/data/scimago_forensic.json`) and TCI (`public/data/tci_journals.json`) datasets for exact quartile/tier matching, and triggers the TH backfill call only when eligible TH journal candidates `< 10`.
   - Returns sanitized error JSON (scrubbing any server secret) with `Cache-Control: no-store` on upstream failures.

3. **Frontend Service & 3-Tab UI (`src/services/dailyPicks.ts`, `src/components/DailyPicksTab.tsx`, `src/components/PaperCard.tsx`, `src/App.tsx`, `src/components/InternationalTab.tsx`, `src/components/ThaiTab.tsx`)**:
   - Client session cache keyed by `APP_BUILD_ID` + Bangkok date, with clean fallback to direct OpenAlex only when `/api/daily-picks` returns `404` or `text/html` (local `vite preview`).
   - 3-tab mobile-friendly navigation (`min-h-[46px]`): **`แนะนำวันนี้`** *(default)*, **`เปเปอร์ต่างประเทศ`**, and **`เปเปอร์ไทย / วิทยานิพนธ์`** (Search tabs retain clean Google-style empty state with 0 auto-fetch on direct visit).
   - `DailyPicksTab` renders today's Thai Buddhist Era date, concise 1-line subtitle, filter pills (`ทั้งหมด (10)` | `ต่างประเทศ (5)` | `ไทย (5)`), two sections (`เปเปอร์ต่างประเทศแนะนำ (5)` / `เปเปอร์ไทยแนะนำ (5)`), loading skeletons, and calm retry state.
   - `PaperCard` renders an optional top highlight strip with a clickable `matchedKeyword` button (jumping straight to the EN or TH Search tab pre-filled and searching that keyword) alongside the `highlightReason` pill.

---

## 2. Modified & Added Files

- `src/types/paper.ts`
- `src/utils/dailyRanking.ts` *(new)*
- `functions/api/daily-picks.ts` *(new)*
- `src/services/dailyPicks.ts` *(new)*
- `src/components/DailyPicksTab.tsx` *(new)*
- `src/components/PaperCard.tsx`
- `src/components/InternationalTab.tsx`
- `src/components/ThaiTab.tsx`
- `src/App.tsx`
- `src/__tests__/dailyPicks.test.ts` *(new)*
- `docs/ANTIGRAVITY_REPORT.md`

---

## 3. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :---: | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 42 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` (includes `src/` + `functions/`) |
| **Production Build** | `npm run build` | **PASS** | Built in `867ms`; emitted `dist/_headers`, `dist/version.json` (`20261230081146-306299a`), JS bundle `101.17 kB` gzip |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **67 / 67 passed** across 7 test files (`dailyPicks`: 12, `core`: 18, `searchEngine`: 13, `uiDeclutter`: 7, `openalex`: 7, `proxy`: 5, `cacheVersion`: 5) — verifies determinism, zero `Math.random`, scoring/eligibility, consecutive Bangkok date rotation, Thai 5-paper backfill, `/api/daily-picks` 405 + 24h Edge Cache + secret redaction, and client session cache/fallback |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (`0` issues; zero secrets or `VITE_OPENALEX_API_KEY`) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + mocked `/api/daily-picks` & `/api/openalex` | **PASS** | `แนะนำวันนี้` active by default with 5 EN + 5 TH cards, reason badges, filter pills (`ทั้งหมด`/`ต่างประเทศ`/`ไทย`), EN & TH `matchedKeyword` chip jump-to-search, direct EN/TH tab 0 auto-fetch + first-click custom search; Fingerprint header (no `ศูนย์ช่วย`), `footer=0`, `html/body overflowY=visible`, `body=16px`, `title=19px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`390x844` touch)** | `vite preview` + touch `.tap()` + mocked APIs | **PASS** | All Daily Picks, filter pills, keyword-jump, 0 auto-fetch Search tabs, and first-tap custom search checks passed; `footer=0`, `html/body overflowY=visible`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`360x800` touch)** | `vite preview` + touch `.tap()` + mocked APIs | **PASS** | All Daily Picks, filter pills, keyword-jump, 0 auto-fetch Search tabs, and first-tap custom search checks passed; `footer=0`, `html/body overflowY=visible`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |

---

## 4. Security & Deployment Notes
- **Cloudflare Pages Build Settings**: `npm run build` → output directory `dist`; Functions directory `functions/` (serves `/api/daily-picks` and `/api/openalex`).
- **Environment Secrets**: Server-side Cloudflare Pages Secret `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) only; zero client-side API keys.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
