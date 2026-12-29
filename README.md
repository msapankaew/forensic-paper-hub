# Forensic DNA & Shedder Paper Hub

A mobile-first, neutral academic paper search and discovery hub built for Forensic Science, Forensic DNA, and Shedder Status university students.

## Features

- **Tab 1 — เปเปอร์ต่างประเทศ (International Papers)**:
  - 6 curated forensic Boolean query recipes (Shedder Status, Latent/Touch DNA Visualization, Sample Collection, Direct PCR & Extraction, DNA Transfer & Persistence, MPS/Phenotyping/Wildlife DNA)
  - SCImago Quartile badges (`Q1`–`Q4`) and filtering + `All Papers` vs `Forensic Journals Only (Q1–Q4)` scope toggle
  - Substrate/Evidence and Method/Technique filter chips (AND logic), Article Type, Year Range, and Sort controls
  - Educational **"ดูสูตรคำค้น (Show Search Query)"** Boolean query inspector with 1-click Copy
  - Reconstructed abstracts from OpenAlex `abstract_inverted_index`, safe DOI/source links, and **APA 7th / Vancouver** citation generator
- **Tab 2 — เปเปอร์ไทย & วิทยานิพนธ์ (Thai Papers & Theses — Hybrid)**:
  - 6 grouped Thai & transliterated keyword chips with zero-scraping quick launchers for **ThaiJO**, **ThaiLIS (วิทยานิพนธ์)**, **Google Scholar (ไทย)**, and 1-click clipboard copy
  - Live **OpenAlex TH** (`authorships.institutions.country_code:TH`) search matched against **TCI กลุ่ม 1 / TCI กลุ่ม 2** journals
- **Performance & Security**:
  - 500ms search debouncing, `AbortController` request cancellation, and 15-minute `sessionStorage` response cache
  - Strict `http://` / `https://` URL sanitization (`rel="noopener noreferrer"`), zero `dangerouslySetInnerHTML`, and visible Thai academic privacy banner

## Local Development

```bash
npm install
npm run dev
```

Optional local fallback configuration (`.env.local`, used only when `/api/openalex` proxy is absent):

```bash
VITE_OPENALEX_MAILTO=your-institutional-email@example.edu
```

> **Security Note**: Never put an OpenAlex API key in any `VITE_*` variable. In production on Cloudflare Pages, configure `OPENALEX_API_KEY` (and optional `OPENALEX_MAILTO`) as **server-side Environment Variables / Secrets** for the `/api/openalex` Pages Function (`functions/api/openalex.ts`), which also caches responses at the Cloudflare Edge for 1 hour (`Cache-Control: public, max-age=3600`).

## Quality Assurance & Testing

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test
python3 scripts/qa_audit.py
python3 scripts/verify_issns.py --strict
python3 scripts/live_openalex_smoke.py
# Or with your free OpenAlex API key:
OPENALEX_API_KEY="<your-free-openalex-key>" python3 scripts/live_openalex_smoke.py
```

## Updating SCImago Dataset from Official CSV

Download the official SCImago Journal Rank CSV (`;` delimited, UTF-8-SIG) and run:

```bash
# Forensic / Legal Medicine / Genetics / Toxicology / Criminalistics journals (Q1-Q4)
python3 scripts/convert_scimago_csv.py scimagojr.csv --output public/data/scimago_forensic.json

# Or export all Q1-Q4 journals
python3 scripts/convert_scimago_csv.py scimagojr.csv --all --output public/data/scimago_forensic.json
```

> Note: When `Forensic Journals Only` mode is active, the app uses a 2-pass canonical `issn_l`-first selection capped at 40 ISSNs (`isCoreForensic: true`) so every core Q1–Q4 journal is represented without causing HTTP 400 / 414 URI Too Long errors, while still using the entire JSON dataset for SCImago Q1–Q4 badge matching.

## Cloudflare Pages Deployment

- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Functions directory**: `functions/` (auto-detected by Cloudflare Pages; exposes `/api/openalex`)
- **Node.js version**: `22` (or `20+`)
- **Recommended Server-Side Secrets (Cloudflare Pages > Settings > Environment variables)**:
  - `OPENALEX_API_KEY` — free server-side OpenAlex API key (never exposed to browser JS)
  - `OPENALEX_MAILTO` — optional institutional contact email for OpenAlex polite pool
