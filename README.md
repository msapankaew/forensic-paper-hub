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

Optional OpenAlex polite pool configuration (`.env.local`):

```bash
VITE_OPENALEX_MAILTO=your-institutional-email@example.edu
```

## Quality Assurance & Testing

```bash
npx tsc --noEmit
npm run build
npm run test
python3 scripts/qa_audit.py
```

## Updating SCImago Dataset from Official CSV

Download the official SCImago Journal Rank CSV (`;` delimited, UTF-8-SIG) and run:

```bash
# Forensic / Legal Medicine / Genetics / Toxicology / Criminalistics journals (Q1-Q4)
python3 scripts/convert_scimago_csv.py scimagojr.csv --output public/data/scimago_forensic.json

# Or export all Q1-Q4 journals
python3 scripts/convert_scimago_csv.py scimagojr.csv --all --output public/data/scimago_forensic.json
```

## Cloudflare Pages Deployment

- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Node.js version**: `22` (or `20+`)
- **Optional environment variable**: `VITE_OPENALEX_MAILTO`
