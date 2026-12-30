# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 17:01:24 +0700`
- **Branch**: `main`
- **Base Commit**: `438e12b`
- **Production Build ID**: `20261230095915-438e12b`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved untouched; `public/_headers`, `dist/version.json`, and `useVersionCheck` preserved; no mutable `public/version.json` tracked in git.

---

## 1. Root Cause Confirmed & Permanent Fix (`/api/daily-picks` HTTP 429)

### Confirmed Production Root Cause
Live diagnostics against `https://forensic-paper-hub.pages.dev/api/daily-picks` captured OpenAlex's exact HTTP 429 response:
> `{"error":"Rate limit exceeded","message":"Your query ... for our search cluster, so searches with more than 5 ... plans get 5 a second ... the query (fewer OR/AND/NOT terms). ..."}`

OpenAlex strictly rate-limits `search=` queries containing **more than 5 boolean operators (`OR`/`AND`/`NOT`)**. Previously:
- `buildEnDailyPicksQueryParams` sent **7 `OR` operators** even though the query already filtered by the 32 core forensic journal `issn_l` values.
- `buildThJournalDailyPicksQueryParams` sent **7 `OR` operators**.
- `buildThBackfillDailyPicksQueryParams` sent **5 `OR` operators**.
- `functions/api/daily-picks.ts` fired EN and TH requests concurrently via `Promise.all` with no transient retry and no fallback pool.
- On `404`/`text/html`, frontend services (`src/services/dailyPicks.ts` & `src/services/openalex.ts`) could silently fall back to unauthenticated browser-side `https://api.openalex.org/works` even on non-localhost hostnames.

### Permanent Fixes Implemented

1. **Eliminated Heavy Boolean `search=` Queries (`src/utils/dailyRanking.ts`, `functions/api/daily-picks.ts`, `src/services/dailyPicks.ts`)**:
   - Hard invariant enforced in code & unit tests: **every upstream `/api/daily-picks` OpenAlex URL has `<= 3` boolean operators (`OR`/`AND`/`NOT`) in `search=`** (`countSearchBooleanOperators()`).

   | Pool | `search=` Parameter | Boolean Ops (`OR`/`AND`/`NOT`) | `filter=` Scope | URL Length |
   | :--- | :--- | :---: | :--- | :---: |
   | **EN Core-ISSN Pool** | *(omitted — filter-only)* | **0** | `primary_location.source.issn:<32 core issn_l>,type:article|review,is_retracted:false,from_publication_date:2021-01-01` | `773 chars` |
   | **TH Journal Pool** | `forensic OR DNA OR toxicology` | **2** | `primary_location.source.country_code:TH,type:article|review,is_retracted:false,from_publication_date:2019-01-01` | `439 chars` |
   | **TH Backfill Pool** *(only if TH journal eligible `< 10`)* | `forensic OR DNA OR toxicology` | **2** | `authorships.institutions.country_code:TH,type:article|review,is_retracted:false,from_publication_date:2021-01-01` | `440 chars` |

   - All pools use `sort=cited_by_count:desc&per-page=50&select=...`; `src/utils/dailyRanking.ts` scores, classifies into the 6 Forensic Lab tracks, and rotates deterministically by `Asia/Bangkok` date (zero `Math.random()`).

2. **Sequential Polite Fetching, Transient Retry & `dp-v2` Edge Cache (`functions/api/daily-picks.ts`)**:
   - Replaced `Promise.all` with strictly sequential fetching (`EN` → `250ms` gap → `TH journal` → optional `250ms` gap → `TH backfill`).
   - Added 1 automatic retry with `1000ms` backoff on transient `HTTP 429` or `HTTP 503`.
   - Set clean `User-Agent: ForensicPaperHub/1.0 (SUT Forensic Lab)` header and server-side `OPENALEX_API_KEY` (+ optional `OPENALEX_MAILTO`) attachment without ever leaking secrets into responses, headers, or cache keys.
   - Bumped Edge Cache version to `CACHE_VERSION = 'dp-v2'`; live responses return `source: 'live'` with `Cache-Control: public, max-age=86400` (24-hour TTL).

3. **Localhost-Only Direct Browser Fallback (`src/utils/url.ts`, `src/services/dailyPicks.ts`, `src/services/openalex.ts`)**:
   - Added `isLocalhostHostname()` restricting `404`/`text/html` fallback to `https://api.openalex.org/works` strictly to `localhost` and `127.0.0.1` (`vite preview`).
   - Non-localhost hostnames (such as `*.pages.dev`) NEVER silently fall back to unauthenticated `api.openalex.org`.

4. **Live-Verified Real-Paper Fallback Pool & Calm UI Notice (`src/data/dailyPicksFallback.ts`, `functions/api/daily-picks.ts`, `src/components/DailyPicksTab.tsx`)**:
   - Curated **25 real, live-verified forensic papers** (12 EN Q1–Q2 core forensic papers + 10 TH TCI/ThaiJO forensic articles + 3 Thai-affiliated Q1–Q2 international forensic DNA papers). Every single DOI (`15/15`) was verified live via `doi.org/api/handles` (`responseCode=1`), and every single ThaiJO URL (`10/10`) was verified live via `HTTP 200`.
   - If live OpenAlex fails persistently on either or both sides, `/api/daily-picks` deterministically serves `selectDailyCuratedPicks()` over the verified fallback pool for the failed side with `source: 'fallback'` and `Cache-Control: public, max-age=300` (5-minute TTL) so students never see a dead red error card and Cloudflare automatically retries live OpenAlex 5 minutes later.
   - `DailyPicksTab.tsx` now computes filter pill counts dynamically from actual loaded arrays (no static `(10)` / `(5)` while loading or empty) and renders a subtle, calm 1-line amber notice (`แสดงรายการคัดสรรสำรองชั่วคราว — แตะรีเฟรชเพื่อดึงข้อมูลสด`) with a compact `>= 44px` refresh button whenever `source === 'fallback'`.

---

## 2. Modified & Added Files

- `src/types/paper.ts`
- `src/utils/url.ts`
- `src/utils/dailyRanking.ts`
- `src/data/dailyPicksFallback.ts` *(new)*
- `functions/api/daily-picks.ts`
- `src/services/dailyPicks.ts`
- `src/services/openalex.ts`
- `src/components/DailyPicksTab.tsx`
- `src/__tests__/dailyPicks.test.ts`
- `src/__tests__/openalex.test.ts`
- `src/__tests__/uiDeclutter.test.tsx`
- `docs/ANTIGRAVITY_REPORT.md`

---

## 3. Verification Results

| Gate | Command / Scope | Status | Details |
| :--- | :--- | :---: | :--- |
| **Lint** | `npm run lint` (`oxlint`) | **PASS** | `0 warnings, 0 errors` across 43 files (116 rules) |
| **TypeScript (Root)** | `npx tsc --noEmit` | **PASS** | `0 errors` |
| **TypeScript (App + Functions)** | `npx tsc -p tsconfig.app.json --noEmit` | **PASS** | `0 errors` (covers `src/` + `functions/`) |
| **Production Build** | `npm run build` | **PASS** | Built in `1.10s`; emitted `dist/_headers`, `dist/version.json` (`20261230095915-438e12b`), JS bundle `108.24 kB` gzip |
| **Cloudflare Functions Bundle** | Vite SSR/ESM bundle check on `functions/api/daily-picks.ts` & `functions/api/openalex.ts` | **PASS** | Both Pages Functions bundle cleanly with `0` errors |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **73 / 73 passed** across 7 test files (`dailyPicks`: 16, `core`: 18, `searchEngine`: 13, `uiDeclutter`: 8, `openalex`: 8, `proxy`: 5, `cacheVersion`: 5) — explicitly verifies `<= 3` boolean ops (`0` EN, `2` TH), sequential execution (`maxInFlight = 1`, `250ms` gap), `1000ms` retry on transient 429, graceful verified fallback (`source: 'fallback'`, `max-age=300`) on full & partial failure without secret leakage, non-localhost fallback blocking, dynamic pill counts, and fallback amber notice |
| **Live Fallback DOI & ThaiJO Audit** | Python live verifier on `src/data/dailyPicksFallback.ts` | **PASS** | **15 / 15 DOIs** verified via `doi.org/api/handles` (`responseCode=1`) and **10 / 10 ThaiJO URLs** verified via live `HTTP 200` |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (`0` issues; zero secrets or `VITE_OPENALEX_API_KEY`) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + live 5+5 & fallback flows | **PASS** | Live 5+5 picks, filter pills, keyword-jump, 0 auto-fetch Search tabs, calm amber fallback notice, `44px` refresh button → live transition; `footer=0`, `body=16px`, `title=19px`, `overflow_live=0px`, `overflow_fallback=0px`, `0` console/page errors |
| **Playwright E2E (`390x844` touch)** | `vite preview` + touch `.tap()` + live & fallback flows | **PASS** | All live 5+5 & fallback notice/refresh checks passed; `footer=0`, `body=16px`, `title=18px`, `refresh_btn_h=44px`, `overflow_live=0px`, `overflow_fallback=0px`, `0` console/page errors |
| **Playwright E2E (`360x800` touch)** | `vite preview` + touch `.tap()` + live & fallback flows | **PASS** | All live 5+5 & fallback notice/refresh checks passed; `footer=0`, `body=16px`, `title=18px`, `refresh_btn_h=44px`, `overflow_live=0px`, `overflow_fallback=0px`, `0` console/page errors |

---

## 4. Security & Deployment Notes
- **Cloudflare Pages Build Settings**: `npm run build` → output directory `dist`; Functions directory `functions/` (serves `/api/daily-picks` and `/api/openalex`).
- **Environment Secrets**: Server-side Cloudflare Pages Secret `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) only; zero client-side API keys.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
