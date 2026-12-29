# Antigravity Verification & Hardening Report

- **Timestamp (Asia/Bangkok)**: `2026-12-29 22:00:04 +07 (+0700)`
- **Branch**: `main`
- **Base Commit**: `be48c75` (preserved `.github/workflows/sync-drive-report.yml` via `git pull --rebase origin main`)
- **Release Scope**: Second-pass Live API & Production Hardening Audit

---

## 1. Summary of Changes

1. **Live OpenAlex ISSN Verification & Dataset Corrections (`scripts/verify_issns.py`)**
   - Verified every journal in `public/data/scimago_forensic.json` (32 journals spanning Q1–Q4) and `public/data/tci_journals.json` (21 journals spanning TCI กลุ่ม 1 and TCI กลุ่ม 2) directly against OpenAlex's live Sources API (`https://api.openalex.org/sources/issn:<ISSN>`).
   - **SCImago Q1–Q4 fixes**: Added 3 OpenAlex-indexed ISSNs (`00443433` for *International Journal of Legal Medicine*, `26662264` for *Forensic Imaging*, `27205983` for *Problems of Forensic Sciences*). All 32/32 journals verified live with `0` diffs.
   - **TCI Thai journals fixes**: Corrected mismatched/outdated ISSNs caught live (e.g., *Srinakharinwirot University Journal of Sciences and Technology* -> `29852641`, *Journal of Science and Technology, Ubon Ratchathani University* -> `30571472`, *Asian Health, Science and Technology Reports (formerly NUJST)* -> `30277167`), removed non-indexed ISSNs, added missing eISSNs (*Chiang Mai Journal of Science*, *Songklanakarin Journal of Science and Technology*, *Siriraj Medical Journal*, *Journal of the Medical Association of Thailand*, *KKU Science Journal*), and expanded with verified Thai biomedical/forensic science journals (*Journal of Associated Medical Sciences*, *Journal of Health Science and Medical Research*, *The Thai Journal of Veterinary Medicine*, *Maejo International Journal of Science and Technology*, *Ramathibodi Medical Journal / Research Medical Journal*, *Thai Journal of Public Health and Health Sciences*, *Recent Science and Technology*). All 21/21 TCI journals verified live with `0` diffs.

2. **URL-Length Hardening & OpenAlex 2026 Quota Protection (`src/utils/issn.ts`, `src/services/openalex.ts`)**
   - Enforced a strict **40-ISSN cap** (`MAX_FORENSIC_FILTER_ISSNS = 40`) restricted to `isCoreForensic: true` journals both in `collectForensicFilterIssns()` and defensively inside `capIssnFilters()` / `buildOpenAlexUrl()`, ensuring future SCImago JSON expansions never trigger HTTP 400 / 414 URI Too Long errors while preserving 100% of the JSON dataset for Q1–Q4 badge matching.
   - Added optional `VITE_OPENALEX_API_KEY` support (never hardcoded) and enriched HTTP 429 error messaging when OpenAlex returns `reason: "daily_budget"` (shared-IP anonymous daily quota exhausted — critical for university campus Wi-Fi).

3. **Client-Side Filter Transparency (`src/components/InternationalTab.tsx`)**
   - Added a subtle Thai status notice (`data-testid="quartile-hidden-notice"`) whenever client-side Quartile / Unranked filters hide items on the current page, displaying exact hidden counts plus 1-click **"รวม Unranked / Other"** and **"แสดงทุก Quartile"** actions.

4. **Live Smoke Testing & Reporting (`scripts/live_openalex_smoke.py`, `docs/ANTIGRAVITY_REPORT.md`)**
   - Created `scripts/live_openalex_smoke.py` covering all 6 International topic presets (both `All Papers` and `Forensic Journals Only` modes) plus the Thai Tab `country_code:TH` query, verifying URL length limits, HTTP 200 status, non-empty results, valid URLs, and readable abstracts.

### Modified & Created Files
- `public/data/scimago_forensic.json` (modified)
- `public/data/tci_journals.json` (modified)
- `src/utils/issn.ts` (modified)
- `src/services/openalex.ts` (modified)
- `src/components/InternationalTab.tsx` (modified)
- `src/__tests__/core.test.ts` (modified)
- `src/__tests__/openalex.test.ts` (modified)
- `scripts/verify_issns.py` (created)
- `scripts/live_openalex_smoke.py` (created)
- `.env.example` (modified)
- `README.md` (modified)
- `docs/ANTIGRAVITY_REPORT.md` (created)

---

## 2. Verification Gate Results

| Gate | Command | Status | Exact Result |
| :--- | :--- | :---: | :--- |
| Linter | `npm run lint` | PASS | `0 warnings, 0 errors` (23 files, 116 rules) |
| TypeScript | `npx tsc --noEmit` & `npx tsc -p tsconfig.app.json --noEmit` | PASS | `0 errors` |
| Production Build | `npm run build` | PASS | Built in `797ms` (`dist/assets/index-*.js`: `87.07 kB` gzip) |
| Unit Tests | `npm run test` | PASS | `21 / 21 tests passed` (2 test files) |
| Data & Security QA | `python3 scripts/qa_audit.py` | PASS | `4 / 4 suites passed` (`0` issues) |
| Live ISSN Verification | `python3 scripts/verify_issns.py --strict` | PASS | `53 / 53 journals verified live` (SCImago `32/32`, TCI `21/21`, `diffs=0`, `unmatched=0`) |
| Live OpenAlex Works Smoke | `python3 scripts/live_openalex_smoke.py` | QUOTA LIMIT (`HTTP 429`) | All 13 URL lengths verified safe (`max=805 chars <= 2048`, `core_issns=40`); live `/works` hit OpenAlex shared-IP `daily_budget` limit (`$0 remaining` without `OPENALEX_API_KEY`) |
| Playwright E2E (3 Viewports) | `1440x900`, `390x844`, `360x800` against `vite preview` | PASS | `3 / 3 viewports passed` (`0` unexpected console errors, `0` uncaught page errors, `0` horizontal overflow) |

---

## 3. Live OpenAlex Smoke Test Details & Warnings

### Per-Query Status (`scripts/live_openalex_smoke.py`)

| # | Query Scope | URL Length | Live Result |
| :-: | :--- | :-: | :--- |
| 1 | Preset 1: Shedder Status & Deposition (`All Papers`) | `253 chars` | `HTTP 429 (daily_budget)` |
| 2 | Preset 1: Shedder Status & Deposition (`Forensic Only`, 40 ISSNs) | `742 chars` | Skipped after `daily_budget` 429 |
| 3 | Preset 2: Latent / Touch DNA Visualization (`All Papers`) | `308 chars` | Skipped after `daily_budget` 429 |
| 4 | Preset 2: Latent / Touch DNA Visualization (`Forensic Only`, 40 ISSNs) | `797 chars` | Skipped after `daily_budget` 429 |
| 5 | Preset 3: Sample Collection & Evidence (`All Papers`) | `281 chars` | Skipped after `daily_budget` 429 |
| 6 | Preset 3: Sample Collection & Evidence (`Forensic Only`, 40 ISSNs) | `770 chars` | Skipped after `daily_budget` 429 |
| 7 | Preset 4: Direct PCR & DNA Extraction (`All Papers`) | `266 chars` | Skipped after `daily_budget` 429 |
| 8 | Preset 4: Direct PCR & DNA Extraction (`Forensic Only`, 40 ISSNs) | `755 chars` | Skipped after `daily_budget` 429 |
| 9 | Preset 5: DNA Transfer & Persistence (`All Papers`) | `253 chars` | Skipped after `daily_budget` 429 |
| 10 | Preset 5: DNA Transfer & Persistence (`Forensic Only`, 40 ISSNs) | `742 chars` | Skipped after `daily_budget` 429 |
| 11 | Preset 6: MPS, Phenotyping & Wildlife DNA (`All Papers`) | `316 chars` | Skipped after `daily_budget` 429 |
| 12 | Preset 6: MPS, Phenotyping & Wildlife DNA (`Forensic Only`, 40 ISSNs) | `805 chars` | Skipped after `daily_budget` 429 |
| 13 | Thai Tab (`authorships.institutions.country_code:TH`) | `215 chars` | Skipped after `daily_budget` 429 |

### Diagnostic Note & Actionable Production Recommendation
- **Root Cause**: OpenAlex enforces a shared-IP anonymous daily budget (`$0.10/day`) for `/works` list/search endpoints when no `api_key` is provided. On this shared cloud NAT IP, the anonymous daily budget was already exhausted (`dailyRemainingUsd: 0`, `retryAfter: 27573s`, resets at `22:39 UTC`). By contrast, OpenAlex's singleton `/sources/issn:<ISSN>` endpoint carries `$0` credit cost, allowing all 53 journals to verify live with `HTTP 200`.
- **Production Action**: To prevent university campus Wi-Fi users (who also share a NAT IP) from encountering `HTTP 429 daily_budget`, register a free OpenAlex API key and set `VITE_OPENALEX_API_KEY` in Cloudflare Pages environment variables (and `OPENALEX_API_KEY` when running `python3 scripts/live_openalex_smoke.py` locally or in CI).
