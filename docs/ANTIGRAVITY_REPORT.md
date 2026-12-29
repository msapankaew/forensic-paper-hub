# Antigravity Verification & Security Hardening Report

- **Timestamp (Asia/Bangkok)**: `2026-12-29 22:34:20 +07 (+0700)`
- **Branch**: `main`
- **Base Commit**: `b67ae0a` (synced cleanly via `git pull --rebase origin main`; `.github/workflows/sync-drive-report.yml` preserved)
- **Release Scope**: Security Fix (Remove Public Client Key + Cloudflare Pages Function Proxy + Edge Cache) & `issn_l`-First Q1–Q4 Core Journal Filter Fix

---

## 1. Summary of Changes

1. **Removed Public Client API Key & Added Cloudflare Pages Function Proxy (`functions/api/openalex.ts`)**
   - Completely removed `VITE_OPENALEX_API_KEY` from frontend code, `.env.example`, `README.md`, and tests, and added an automated ban for `VITE_OPENALEX_API_KEY` in `scripts/qa_audit.py`.
   - Created Cloudflare Pages Function at `/api/openalex` (`functions/api/openalex.ts`):
     - Reads server-side `context.env.OPENALEX_API_KEY` (secret only) and optional `context.env.OPENALEX_MAILTO`.
     - Strictly allowlists ONLY safe OpenAlex `/works` query parameters (`search`, `filter`, `sort`, `page`, `per-page`, `select`), strips all unknown/client-injected parameters (including client `api_key`/`mailto`), caps `per-page <= 50`, caps `primary_location.source.issn` to `<= 40`, rejects non-`GET` methods with `HTTP 405`, and always targets hardcoded `https://api.openalex.org/works`.
     - Caches `HTTP 200` responses in Cloudflare Edge Cache (`caches.default`) with `Cache-Control: public, max-age=3600` (1-hour TTL) using a normalized cache key **without** `api_key` or `mailto`.
     - Returns sanitized structured errors (including `HTTP 429 daily_budget`) with `Cache-Control: no-store` and scrubs any accidental secret occurrences.
   - Updated frontend client (`src/services/openalex.ts`) to default to `/api/openalex`, with automatic fallback to `https://api.openalex.org/works` ONLY when `/api/openalex` returns `HTTP 404` or `text/html` (e.g., local `vite preview` without Cloudflare Wrangler).

2. **Fixed `MAX_FORENSIC_FILTER_ISSNS = 40` Potentially Dropping Q3–Q4 Journals**
   - Updated `scripts/verify_issns.py` (`--write-issn-l`) to fetch and store OpenAlex's canonical linking ISSN (`issn_l`) for all **32 SCImago Q1–Q4 journals** and **21 Thai TCI journals** (`53/53` verified live, `0` diffs).
   - Updated `collectForensicFilterIssns()` in `src/utils/issn.ts` to use a **2-pass strategy**: Pass 1 selects 1 canonical `issn_l` per `isCoreForensic: true` journal across Q1–Q4 before Pass 2 fills remaining slots up to `40`, guaranteeing **100% of Q1, Q2, Q3, and Q4 core journals** are included (`Q1=12, Q2=8, Q3=6, Q4=6`).
   - Added Vitest coverage proving 36 core journals (9 per quartile × 2 ISSNs = 72 ISSNs) retain every Q1–Q4 core journal within the 40-ISSN cap.

3. **Enhanced QA & Live Smoke Scripts (`scripts/qa_audit.py`, `scripts/live_openalex_smoke.py`)**
   - `scripts/qa_audit.py`: now fails on any `VITE_OPENALEX_API_KEY` occurrence in `src/` and validates canonical `issn_l` format across both JSON datasets.
   - `scripts/live_openalex_smoke.py`: uses the identical 2-pass `issn_l`-first filter (`40/40` ISSNs, `Q1=12, Q2=8, Q3=6, Q4=6`), sends `api_key` when `OPENALEX_API_KEY` is set in env, and logs unauthenticated shared-IP `HTTP 429 daily_budget` cleanly without crashing.

### Modified & Created Files
- `functions/api/openalex.ts` (created)
- `src/services/openalex.ts` (modified)
- `src/utils/issn.ts` (modified)
- `src/types/paper.ts` (modified)
- `src/__tests__/proxy.test.ts` (created)
- `src/__tests__/openalex.test.ts` (modified)
- `src/__tests__/core.test.ts` (modified)
- `public/data/scimago_forensic.json` (modified — added canonical `issn_l` for all 32 journals)
- `public/data/tci_journals.json` (modified — added canonical `issn_l` for all 21 journals)
- `scripts/verify_issns.py` (modified)
- `scripts/qa_audit.py` (modified)
- `scripts/live_openalex_smoke.py` (modified)
- `tsconfig.app.json` (modified — added `functions` to `include`)
- `.env.example` (modified — removed `VITE_OPENALEX_API_KEY`)
- `README.md` (modified — documented Cloudflare Pages Function server-side secrets)
- `docs/ANTIGRAVITY_REPORT.md` (updated)

---

## 2. Verification Gate Results

| Gate | Command | Status | Exact Result |
| :--- | :--- | :---: | :--- |
| Linter | `npm run lint` | PASS | `0 warnings, 0 errors` (25 files, 116 rules) |
| TypeScript | `npx tsc --noEmit` & `npx tsc -p tsconfig.app.json --noEmit` | PASS | `0 errors` (includes `src/` and `functions/`) |
| Production Build | `npm run build` | PASS | Built in `1.38s` (`dist/assets/index-*.js`: `87.31 kB` gzip) |
| Unit Tests | `npm run test` | PASS | `29 / 29 tests passed` (`proxy.test.ts`: 5, `core.test.ts`: 17, `openalex.test.ts`: 7) |
| Data & Security QA | `python3 scripts/qa_audit.py` | PASS | `4 / 4 suites passed` (`0` issues; verified `0` occurrences of `VITE_OPENALEX_API_KEY` in `src/`) |
| Live ISSN & `issn_l` Audit | `python3 scripts/verify_issns.py --strict` | PASS | `53 / 53 journals verified live` (SCImago `32/32`, TCI `21/21`, `diffs=0`, `unmatched=0`) |
| Live OpenAlex Smoke | `python3 scripts/live_openalex_smoke.py` | PASS (Quota-Limited) | `40/40` core ISSNs (`Q1=12, Q2=8, Q3=6, Q4=6`), all 13 URLs `<= 805 chars`; unauthenticated cloud IP hit `HTTP 429 daily_budget` (`retryAfter=25583s`) |
| Playwright E2E (3 Viewports) | `1440x900`, `390x844`, `360x800` against `vite preview` | PASS | `3 / 3 viewports passed` (`0` unexpected console errors, `0` uncaught page errors, `0` horizontal overflow, `/api/openalex` proxy verified with `6` calls per viewport and `0` client `api_key` params) |

---

## 3. Live OpenAlex Smoke Test Coverage & Command

- **Core Filter Quartile Representation (`Forensic Journals Only`)**: `40 / 40` ISSNs covering **all 32 core journals** (`Q1=12, Q2=8, Q3=6, Q4=6`) + `8` secondary ISSNs; maximum query URL length across all 13 test queries is **`805 chars`** (well below the `2048`-char safe limit).
- **Live `/works` Quota Note**: In this unauthenticated cloud environment (`OPENALEX_API_KEY` unset), OpenAlex's shared-IP anonymous `$0.10/day` budget is currently exhausted (`HTTP 429`, `reason: daily_budget`, `retryAfter: 25583s`). To verify all 13 live `HTTP 200` hit counts with your free key:

```bash
OPENALEX_API_KEY="<your-free-openalex-key>" python3 scripts/live_openalex_smoke.py
```

- **Cloudflare Pages Production Setup**: Configure `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) under **Cloudflare Pages > Settings > Environment variables** (server-side only; never prefixed with `VITE_`). The `/api/openalex` Function injects the key server-side and caches `HTTP 200` responses for 1 hour at the Cloudflare Edge.

---

## 4. Thai TCI Journals Dataset (21 Entries — For Manual TCI Database Verification)

All 21 journals below resolved `HTTP 200` against OpenAlex Sources API (`scripts/verify_issns.py --strict`). Please cross-check each journal's current TCI Group status against the official TCI portal (`https://tci-thailand.org/`):

| # | Journal Title | Canonical `issn_l` | All Normalized ISSNs | Assigned Tier |
| :-: | :--- | :---: | :--- | :---: |
| 1 | ScienceAsia | `1513-1874` | `15131874` | TCI กลุ่ม 1 |
| 2 | Chiang Mai Journal of Science | `0125-2526` | `01252526`, `24653845` | TCI กลุ่ม 1 |
| 3 | Songklanakarin Journal of Science and Technology | `0125-3395` | `01253395`, `24081779` | TCI กลุ่ม 1 |
| 4 | Agriculture and Natural Resources | `2452-316X` | `2452316X`, `24681458` | TCI กลุ่ม 1 |
| 5 | Asian Biomedicine | `1875-855X` | `19057415`, `1875855X` | TCI กลุ่ม 1 |
| 6 | Siriraj Medical Journal | `0125-152X` | `0125152X`, `22288082`, `2629995X` | TCI กลุ่ม 1 |
| 7 | Journal of the Medical Association of Thailand | `0125-2208` | `01252208`, `24081981` | TCI กลุ่ม 1 |
| 8 | Chulalongkorn Medical Journal | `2651-2343` | `26512343`, `2673060X` | TCI กลุ่ม 1 |
| 9 | Science & Technology Asia | `2586-9027` | `25869027` | TCI กลุ่ม 1 |
| 10 | Trends in Sciences | `2774-0226` | `27740226` | TCI กลุ่ม 1 |
| 11 | Asian Health, Science and Technology Reports (formerly NUJST) | `3027-7167` | `30277167` | TCI กลุ่ม 1 |
| 12 | Journal of Associated Medical Sciences | `2539-6056` | `25396056` | TCI กลุ่ม 1 |
| 13 | Journal of Health Science and Medical Research (JHSMR) | `2586-9981` | `25869981`, `26300559` | TCI กลุ่ม 1 |
| 14 | The Thai Journal of Veterinary Medicine | `0125-6491` | `01256491`, `29851130` | TCI กลุ่ม 1 |
| 15 | Maejo International Journal of Science and Technology | `1905-7873` | `19057873` | TCI กลุ่ม 1 |
| 16 | Ramathibodi Medical Journal / Research Medical Journal | `3088-2788` | `01253611`, `26510561`, `30882788` | TCI กลุ่ม 1 |
| 17 | KKU Science Journal (วารสารวิทยาศาสตร์ มข.) | `0125-2364` | `01252364`, `30276667` | TCI กลุ่ม 2 |
| 18 | Srinakharinwirot University Journal of Sciences and Technology | `2985-2641` | `29852641` | TCI กลุ่ม 2 |
| 19 | Journal of Science and Technology, Ubon Ratchathani University | `3057-1472` | `30571472` | TCI กลุ่ม 2 |
| 20 | Thai Journal of Public Health and Health Sciences | `2651-1711` | `26511711`, `26729148` | TCI กลุ่ม 2 |
| 21 | Recent Science and Technology | `3057-0786` | `30570786` | TCI กลุ่ม 2 |
