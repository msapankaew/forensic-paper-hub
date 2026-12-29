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

Optional OpenAlex configuration (`.env.local` — recommended for shared campus Wi-Fi):

```bash
VITE_OPENALEX_MAILTO=your-institutional-email@example.edu
VITE_OPENALEX_API_KEY=your-free-openalex-api-key
```

## Quality Assurance & Testing

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test
python3 scripts/qa_audit.py
python3 scripts/verify_issns.py --strict
python3 scripts/live_openalex_smoke.py
```

## Updating SCImago Dataset from Official CSV

Download the official SCImago Journal Rank CSV (`;` delimited, UTF-8-SIG) and run:

```bash
# Forensic / Legal Medicine / Genetics / Toxicology / Criminalistics journals (Q1-Q4)
python3 scripts/convert_scimago_csv.py scimagojr.csv --output public/data/scimago_forensic.json

# Or export all Q1-Q4 journals
python3 scripts/convert_scimago_csv.py scimagojr.csv --all --output public/data/scimago_forensic.json
```

> Note: When `Forensic Journals Only` mode is active, the app caps the OpenAlex `primary_location.source.issn` filter to at most 40 core forensic ISSNs (`isCoreForensic: true`) to prevent HTTP 400 / 414 URI Too Long errors while still using the entire JSON dataset for SCImago Q1–Q4 badge matching.

## Cloudflare Pages Deployment

- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Node.js version**: `22` (or `20+`)
- **Optional environment variables**:
  - `VITE_OPENALEX_MAILTO`
  - `VITE_OPENALEX_API_KEY` (free key from OpenAlex; avoids shared-IP daily quota exhaustion)
