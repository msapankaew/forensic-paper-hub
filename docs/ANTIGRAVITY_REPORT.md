# Antigravity Verification & Release Report — Forensic Paper Hub (Forensic Lab, SUT)

- **Timestamp (Asia/Bangkok)**: `2026-12-30 14:47:03 +0700`
- **Branch**: `main`
- **Base Commit**: `77ddfda`
- **Production Build ID**: `20261230074526-77ddfda`
- **Workflow Preservation**: `.github/workflows/sync-drive-report.yml` preserved untouched; no mutable `public/version.json` tracked in git.

---

## 1. Exact Root Causes Diagnosed (Commit `77ddfda`)

Users on mobile reported that typing a custom free-text query and tapping **"ค้นหา"** (or pressing **Enter**) did nothing. Inspection of `KeywordSearchBar.tsx`, `InternationalTab.tsx`, `ThaiTab.tsx`, `keywords.ts`, and `queryBuilder.ts` identified four concrete issues:

1. **Mobile Inline Auto-Suggest Layout Shift Stealing the "ค้นหา" Tap (`src/components/KeywordSearchBar.tsx`)**:
   - The `<ul role="listbox">` auto-suggest dropdown was nested inside the input wrapper `<div className="relative flex-1 min-w-0">` BEFORE the `"ค้นหา"` button in a `flex-col` mobile layout (`< 640px`), while `sm:absolute` only applied at `>= 640px`.
   - On mobile screens, whenever typed text matched an offline forensic dictionary term, the auto-suggest dropdown rendered inline **directly above** the `"ค้นหา"` button, pushing it down by up to `256px`. Tapping `"ค้นหา"` triggered `input.onBlur`, collapsing the dropdown and shifting the button upward out from under the user's finger before the `click` event could fire.
   - In addition, the input + button were rendered as a plain `<div>` + `<button type="button">` without a semantic `<form onSubmit>` or `enterKeyHint="search"`, preventing mobile virtual keyboard "Search / Go" actions from submitting cleanly.

2. **Stuck Android/Thai IME `isComposingRef` Permanently Blocking `Enter` (`src/components/KeywordSearchBar.tsx`)**:
   - `isComposingRef.current` was set to `true` on `onCompositionStart` and only cleared in `onCompositionEnd` (never on `onBlur`, clear, or submit).
   - On Android Chrome / Gboard / Thai IME, `compositionend` frequently does not fire on blur or keyboard state transitions, leaving `isComposingRef.current === true` permanently stuck. Because `handleKeyDown` returned early whenever `e.nativeEvent.isComposing || isComposingRef.current` was truthy, pressing `Enter` became permanently blocked.

3. **Legacy `localStorage` Recent Searches Format & Non-Defensive Persistence (`src/utils/keywords.ts`, `src/components/InternationalTab.tsx`, `src/components/ThaiTab.tsx`)**:
   - Recent searches used `fph_recent_searches_v2:<tab>` with a fallback converter reading legacy `21af8da` tag-object entries from `fph_recent_searches_v1:<tab>`.
   - Malformed or legacy non-string objects (e.g. `[{"tags":["shedder"],"operator":"AND"}]`) or storage exceptions during synchronous `saveRecentSearch()` inside `executeSearch()` risked throwing and aborting search submission.

4. **Same-Query Repeat Submit & Live DOM Input Sync (`src/components/KeywordSearchBar.tsx`, `src/components/InternationalTab.tsx`, `src/components/ThaiTab.tsx`)**:
   - Re-submitting the same normalized query after an error or edit did not re-trigger the `useEffect` fetch because `submittedQuery` and `hasSearched` did not change.
   - `handleSubmit` read only the React `value` prop instead of syncing against `inputRef.current?.value ?? value` and did not cancel pending blur timers.

---

## 2. Fixes Applied

1. **Hardened `localStorage` Recent Searches (`src/utils/keywords.ts`, `InternationalTab.tsx`, `ThaiTab.tsx`)**:
   - Bumped the `localStorage` key version to **`fph_recent_searches_v3:`** (`RECENT_STORAGE_PREFIX`).
   - Persists strictly sanitized non-empty `string[]` arrays filtered to `typeof item === 'string' && item.trim().length > 0` on **both read and write**.
   - Automatically discards any legacy non-string objects (such as `{ tags: [...], operator: 'AND' }`), self-heals corrupted entries, purges legacy `v1`/`v2` keys on save/clear, and wraps all `localStorage` operations (plus call sites in `executeSearch`) in `try/catch` so storage errors can never abort search submission.

2. **Eliminated Mobile Auto-Suggest Layout Shift (`src/components/KeywordSearchBar.tsx`)**:
   - Wrapped the input and `<button type="submit">` (`ค้นหา`) inside a semantic `<form onSubmit={handleFormSubmit}>` with `enterKeyHint="search"` on the input.
   - Moved the `<ul role="listbox">` auto-suggest dropdown **strictly below** the entire `<form>` (input + Search button row) so closing the dropdown can never shift the `"ค้นหา"` button on mobile (`< 640px`) or desktop (`sm+`).
   - Hardened suggestion selection with `onPointerDown` / `onMouseDown` (`e.preventDefault()`) + `onClick` and managed blur timers cleanly with `blurTimerRef`.

3. **Fixed Stuck Thai/Android IME `isComposing` State (`src/components/KeywordSearchBar.tsx`)**:
   - `<form onSubmit>` and `"ค้นหา"` clicks are **never** blocked by `isComposingRef`.
   - `isComposingRef.current` is reset to `false` on `onCompositionEnd`, `onBlur`, `handleClearInput`, and `handleSubmit`.
   - `handleKeyDown` skips `Enter` **only** when `e.nativeEvent.isComposing === true || e.keyCode === 229`, preventing stale refs from blocking submission on Android browsers.

4. **End-to-End Free-Text Submission & Repeat-Search Sync (`KeywordSearchBar.tsx`, `InternationalTab.tsx`, `ThaiTab.tsx`)**:
   - `handleSubmit` reads the exact live value (`inputRef.current?.value ?? value`), closes the dropdown immediately, and calls `onSearch` with zero debounce delay.
   - `executeSearch` resets pagination to page 1 and increments `retryCounter` on repeat submits of the same query so `/api/openalex` cleanly re-triggers.

---

## 3. Modified Files

- `src/components/KeywordSearchBar.tsx`
- `src/components/InternationalTab.tsx`
- `src/components/ThaiTab.tsx`
- `src/utils/keywords.ts`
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
| **Production Build** | `npm run build` | **PASS** | Built in `1.04s`; emitted `dist/_headers`, `dist/version.json` (`20261230074526-77ddfda`), JS bundle `94.13 kB` gzip |
| **Unit Tests** | `npm run test` (Vitest) | **PASS** | **55 / 55 passed** across 6 test files (`core`: 18, `searchEngine`: 13, `uiDeclutter`: 7, `openalex`: 7, `cacheVersion`: 5, `proxy`: 5) — includes legacy `21af8da` `localStorage` sanitization, storage exception safety, custom EN/TH queries, open-dropdown layout/submit, and non-blocking Android IME tests |
| **Data, Security & Build Audit** | `python3 scripts/qa_audit.py` | **PASS** | **5 / 5 suites passed** (`0` issues) |
| **Live OpenAlex ISSN Audit** | `python3 scripts/verify_issns.py --strict` | **PASS** | **61 / 61 journals verified live** (`SCImago 32/32`, `TCI 29/29`, `diffs=0`, `unmatched=0`) |
| **Playwright E2E (`1440x900`)** | `vite preview` + pre-seeded legacy `localStorage` + mocked `/api/openalex` | **PASS** | Legacy `[{"tags":["shedder"],"operator":"AND"}]` discarded cleanly; open auto-suggest strictly below Search button; first click on `ค้นหา` with `custom shedder` called `/api/openalex`; `Enter` with `shedder custom test` called `/api/openalex`; Thai tab `การตรวจคราบเลือด` called `/api/openalex` (`country_code:TH`) on first click; `footer=0`, Fingerprint header, `body=16px`, `title=19px`, `overflow=0px`, `overflowY=visible/visible`, `0` console/page errors |
| **Playwright E2E (`390x844` touch)** | `vite preview` + touch `.tap()` + pre-seeded legacy `localStorage` | **PASS** | All functional & geometry checks passed on very first tap (`custom shedder`, `shedder custom test`, `การตรวจคราบเลือด`); `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `overflowY=visible/visible`, `0` console/page errors |
| **Playwright E2E (`360x800` touch)** | `vite preview` + touch `.tap()` + pre-seeded legacy `localStorage` | **PASS** | All functional & geometry checks passed on very first tap (`custom shedder`, `shedder custom test`, `การตรวจคราบเลือด`); `footer=0`, `body=16px`, `title=18px`, `overflow=0px`, `overflowY=visible/visible`, `0` console/page errors |

---

## 5. Security & Deployment Notes
- **Cloudflare Pages Build Settings**: `npm run build` → output directory `dist`.
- **Security Confirmation**: Zero secrets, tokens, API keys, webhooks, or personal emails exist in repository source files or this report.
