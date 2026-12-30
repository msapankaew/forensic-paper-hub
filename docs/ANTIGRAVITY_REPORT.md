# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 21:08:11 +0700`
- **Branch**: `main`
- **Base Commit**: `e7256a5`
- **Production Build ID**: `20261230140633-e7256a5`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved **untouched**; verified it already scopes `on.push` with `paths: ['docs/ANTIGRAVITY_REPORT.md']`, so nightly commits touching only `public/data/daily_picks.json` will **not** trigger Google Drive report syncs.
- **Design & Cache Integrity**: Forensic Yellow & Black theme, minimal Fingerprint header (0 `ศูนย์ช่วย...`, 0 `<footer>`), `>= 16px` body / `>= 18px` card titles, native mobile scroll-capture compatibility, Google-style free-text search (0 auto-fetch), `public/_headers`, `dist/version.json`, and `useVersionCheck` all preserved.

---

## 1. Automated Nightly Pre-Generation & Instant Static-First Architecture

1. **Shared Nightly Generator (`scripts/generate-daily-picks.ts` & `npm run generate:daily-picks`)**:
   - Directly imports single-source-of-truth modules (`src/utils/dailyRanking.ts`, `src/data/thaijoDailyPool.ts`, `src/data/dailyPicksFallback.ts`, `public/data/scimago_forensic.json`, `public/data/tci_journals.json`) via `tsx` with zero duplicated scoring logic.
   - Computes `Asia/Bangkok` date (`YYYY-MM-DD` and Thai Buddhist Era `dateTH`).
   - Enforces the exact 3 zero-boolean-operator OpenAlex queries (`0` `OR`/`AND`/`NOT` terms), strictly sequential fetching (`250ms` polite gap, 1 retry with `1000ms` backoff on HTTP 429/503), and `User-Agent: ForensicPaperHub/1.0 (SUT Forensic Lab)`.
   - Reads `OPENALEX_API_KEY` and optional `OPENALEX_MAILTO` from environment variables only, scrubs secrets from error output, and blocks writing if any key pattern appears in serialized JSON.
   - Produces deterministic formatted JSON at `public/data/daily_picks.json` (`{ dateISO, dateTH, generatedAt, source, enPapers, thPapers }`) with **5 curated EN forensic papers + 5 curated TH forensic papers (3 Thai-script ThaiJO + 2 other Thai forensic)** gated by `isForensicRelevant()`. Tags `source: 'static'` when live OpenAlex succeeds, or `source: 'fallback'` when fallback pools are used (such as unauthenticated local runs).
   - Initial `public/data/daily_picks.json` generated for `2026-12-30` (`30 ธ.ค. 2569`, `5` EN + `5` TH: `3` Thai-script ThaiJO + `2` other Thai forensic; local unauthenticated environment returned HTTP 429 so initial snapshot is tagged `source: 'fallback'` until the first GitHub Actions run with `secrets.OPENALEX_API_KEY`).

2. **GitHub Actions Nightly Workflow (`.github/workflows/update-daily-picks.yml`)**:
   - **Triggers**: `schedule` (`cron: '1 17 * * *'` = **00:01 Asia/Bangkok** daily) and `workflow_dispatch`.
   - **Permissions & Concurrency**: `contents: write`, `group: update-daily-picks`, `cancel-in-progress: false`.
   - **Pipeline**: `actions/checkout@v4` (`fetch-depth: 1`) → `actions/setup-node@v4` (Node 20 + npm cache) → `npm ci` → `npm run generate:daily-picks` (with `OPENALEX_API_KEY` & `OPENALEX_MAILTO` secrets) → strict JSON/3+2/anti-noise/secret-leak validation → conditional commit & push of **ONLY** `public/data/daily_picks.json` using `git pull --rebase origin main` and message `chore(daily-picks): update daily curated picks for <dateISO>`.
   - **`sync-drive-report.yml` `paths` Filter Audit**: Confirmed `.github/workflows/sync-drive-report.yml` has `paths: ['docs/ANTIGRAVITY_REPORT.md']` under `on.push.branches: [main]`, preventing nightly `daily_picks.json` commits from spamming Google Drive.

3. **Instant Static-First Frontend Loading (`src/types/paper.ts`, `src/services/dailyPicks.ts`, `src/components/DailyPicksTab.tsx`)**:
   - Extended `DailyPicksSource` to `'static' | 'live' | 'fallback'` and added optional `generatedAt` to `DailyPicksResponse`.
   - **Fast Path (Default Load)**:
     1. Checks build-and-date-scoped `sessionStorage` cache.
     2. Fetches `/data/daily_picks.json?v=${encodeURIComponent(APP_BUILD_ID)}&d=${todayBangkokISO}` with `{ cache: 'no-cache' }`.
     3. When valid (`enPapers.length > 0 && thPapers.length > 0`), `dateISO === todayBangkokISO`, and `source !== 'fallback'`, returns immediately with **0 calls to `/api/daily-picks`** (`< 0.1s` Cloudflare CDN load).
   - **Automatic Fallback & Resilience**:
     - If `daily_picks.json` is missing, stale (`dateISO !== todayBangkokISO`), or `source === 'fallback'`, OR when the user triggers Refresh (`forceRefresh: true`), automatically calls `/api/daily-picks` (preserving the localhost-only direct OpenAlex guard).
     - If `/api/daily-picks` fails while a valid stale/fallback `daily_picks.json` was loaded, gracefully returns that snapshot instead of showing a red error state.
   - `DailyPicksTab.tsx` treats both `source === 'static'` and `source === 'live'` as healthy (no banner) and displays the calm amber notice only when `source === 'fallback'`.

---

## 2. Modified & Added Files

- `scripts/generate-daily-picks.ts` *(new — shared nightly generator)*
- `public/data/daily_picks.json` *(new — initial generated static snapshot)*
- `.github/workflows/update-daily-picks.yml` *(new — 00:01 Asia/Bangkok scheduled workflow)*
- `package.json` & `package-lock.json` *(added `generate:daily-picks` script & `tsx` devDependency)*
- `src/types/paper.ts`
- `src/services/dailyPicks.ts`
- `src/components/DailyPicksTab.tsx`
- `scripts/qa_audit.py`
- `src/__tests__/dailyPicks.test.ts`
- `src/__tests__/uiDeclutter.test.tsx`
- `docs/ANTIGRAVITY_REPORT.md`

---

## 3. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :---: | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 45 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App + Functions)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` (covers `src/` + `functions/`) |
| **Production Build** | `npm run build` | **PASS** | Built in `521ms`; emitted `dist/_headers`, `dist/version.json` (`20261230140633-e7256a5`), `dist/data/daily_picks.json`, JS bundle `117.98 kB` gzip |
| **Cloudflare Functions Bundle** | `npx rolldown functions/api/daily-picks.ts functions/api/openalex.ts --format esm` | **PASS** | Bundled cleanly in `139ms` (`daily-picks.js` `159.06 kB`, `openalex.js` `6.69 kB`, `0` errors) |
| **Nightly Generator Run** | `npm run generate:daily-picks` + live-mock `source='static'` smoke test | **PASS** | Generated valid `public/data/daily_picks.json` (`5` EN + `5` TH: `3` Thai-script ThaiJO + `2` other Thai forensic); live-mock smoke confirmed `source='static'`, Bangkok rollover (`2026-12-31`), 3 sequential calls, `0` leaked secrets |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **81 / 81 passed** across 7 test files (`dailyPicks`: 23, `core`: 18, `searchEngine`: 13, `uiDeclutter`: 9, `openalex`: 8, `cacheVersion`: 5, `proxy`: 5) — verifies static-first fast path (`0` `/api/daily-picks` calls), stale-date fallback, API-failure snapshot resilience, `forceRefresh`, and healthy `source='static'` UI rendering |
| **Data, Snapshot & Security Audit** | `python3 scripts/qa_audit.py` | **PASS** | **6 / 6 suites passed** (including new `Daily Curated Picks Static Snapshot` & `dist/data/daily_picks.json` artifact checks; `0` noise, `0` leaked secrets) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + static `daily_picks.json` matching today's Bangkok date | **PASS** | `5` EN + `5` TH (`3` Thai-script ThaiJO), `staticCalls=1`, **`apiDailyCalls=0`**, **`apiOpenAlexCalls=0`**, `footer=0`, Fingerprint header, `body=16px`, `title=19px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`390x844` touch)** | `vite preview` + touch `.tap()` + static `daily_picks.json` | **PASS** | `5` EN + `5` TH (`3` Thai-script ThaiJO), `staticCalls=1`, **`apiDailyCalls=0`**, **`apiOpenAlexCalls=0`**, `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |
| **Playwright E2E (`360x800` touch)** | `vite preview` + touch `.tap()` + static `daily_picks.json` | **PASS** | `5` EN + `5` TH (`3` Thai-script ThaiJO), `staticCalls=1`, **`apiDailyCalls=0`**, **`apiOpenAlexCalls=0`**, `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `0` console/page errors |

---

## 4. Operations & Secret Checklist (No Secrets Stored in Repo)

- **GitHub Repository Secrets** (Settings → Secrets and variables → Actions):
  - `OPENALEX_API_KEY` *(recommended so the 00:01 Asia/Bangkok workflow fetches live OpenAlex picks and writes `source: "static"`)*
  - `OPENALEX_MAILTO` *(optional polite-pool contact email)*
- **Cloudflare Pages**:
  - Serves `dist/data/daily_picks.json` directly from Cloudflare CDN (`/data/*` has `Cache-Control: no-cache, must-revalidate` in `public/_headers`), while `/api/daily-picks` remains active as automatic fallback during the brief midnight refresh window or manual Refresh.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files, `public/data/daily_picks.json`, or this report.
