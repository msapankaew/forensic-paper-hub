#!/usr/bin/env python3
"""
Convert an official SCImago Journal Rank (SJR) CSV export into the JSON dataset
format consumed by Forensic DNA & Shedder Paper Hub.

Usage:
  python3 scripts/convert_scimago_csv.py scimagojr.csv --output public/data/scimago_forensic.json
  python3 scripts/convert_scimago_csv.py scimagojr.csv --all --output public/data/scimago_all.json

SCImago CSV notes:
  - Delimiter: ';'
  - Encoding: UTF-8 with BOM (utf-8-sig)
  - Expected columns include: Title, Issn, SJR Best Quartile, Categories
"""

from __future__ import annotations

import argparse
import csv
import datetime
import json
import re
import sys
from pathlib import Path
from typing import Iterable

VALID_QUARTILES = {"Q1", "Q2", "Q3", "Q4"}
ISSN_PATTERN = re.compile(r"^[0-9]{7}[0-9X]$")

DOMAIN_KEYWORDS = (
    "forensic",
    "legal medicine",
    "genetics",
    "toxicology",
    "criminalistics",
    "rechtsmedizin",
    "medico-legal",
    "pathology and forensic medicine",
)

CORE_FORENSIC_KEYWORDS = (
    "forensic",
    "legal medicine",
    "criminalistics",
    "rechtsmedizin",
    "medico-legal",
    "criminology",
)


def normalize_issn(raw: str) -> str | None:
    """Normalize an ISSN string to 8 uppercase alphanumeric characters."""
    cleaned = re.sub(r"[\s-]", "", raw or "").upper()
    if ISSN_PATTERN.match(cleaned):
        return cleaned
    return None


def parse_issns(raw_issn_field: str) -> list[str]:
    """Split and normalize comma/semicolon-separated ISSNs from SCImago CSV."""
    seen: set[str] = set()
    result: list[str] = []
    for part in re.split(r"[,;/|]", raw_issn_field or ""):
        norm = normalize_issn(part)
        if norm and norm not in seen:
            seen.add(norm)
            result.append(norm)
    return result


def matches_keywords(text: str, keywords: Iterable[str]) -> bool:
    lowered = text.lower()
    return any(kw in lowered for kw in keywords)


def convert_scimago_csv(
    input_path: Path,
    include_all: bool = False,
    source_label: str | None = None,
) -> dict:
    """Parse a SCImago CSV file and return the structured JSON payload."""
    journals: list[dict] = []
    seen_titles_issns: set[tuple[str, tuple[str, ...]]] = set()

    with input_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f, delimiter=";")
        if not reader.fieldnames:
            raise ValueError("CSV file has no header row.")

        # Map lowercase trimmed header names for resilience against slight SCImago variations
        header_map = {name.strip().lower(): name for name in reader.fieldnames if name}
        title_col = header_map.get("title")
        issn_col = header_map.get("issn")
        quartile_col = header_map.get("sjr best quartile")
        categories_col = header_map.get("categories")

        missing = [
            label
            for label, col in (
                ("Title", title_col),
                ("Issn", issn_col),
                ("SJR Best Quartile", quartile_col),
                ("Categories", categories_col),
            )
            if col is None
        ]
        if missing:
            raise ValueError(f"Missing required SCImago CSV columns: {', '.join(missing)}")

        for row in reader:
            title = (row.get(title_col) or "").strip()
            quartile = (row.get(quartile_col) or "").strip().upper()
            categories = (row.get(categories_col) or "").strip()
            issns = parse_issns(row.get(issn_col) or "")

            if not title or quartile not in VALID_QUARTILES or not issns:
                continue

            combined_text = f"{title} {categories}"
            if not include_all and not matches_keywords(combined_text, DOMAIN_KEYWORDS):
                continue

            key = (title.lower(), tuple(issns))
            if key in seen_titles_issns:
                continue
            seen_titles_issns.add(key)

            is_core_forensic = matches_keywords(combined_text, CORE_FORENSIC_KEYWORDS)

            journals.append(
                {
                    "title": title,
                    "issns": issns,
                    "quartile": quartile,
                    "categories": categories,
                    "isCoreForensic": is_core_forensic,
                }
            )

    quartile_order = {"Q1": 1, "Q2": 2, "Q3": 3, "Q4": 4}
    journals.sort(
        key=lambda j: (
            not j["isCoreForensic"],
            quartile_order.get(j["quartile"], 99),
            j["title"].lower(),
        )
    )

    today = datetime.date.today().strftime("%Y-%m")
    label = source_label or (
        "SCImago Journal Rank CSV (All Q1-Q4)"
        if include_all
        else "SCImago Journal Rank CSV (Forensic/Genetics/Toxicology Q1-Q4)"
    )

    return {
        "source": label,
        "updatedAt": today,
        "journals": journals,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert SCImago Journal Rank CSV (;-delimited) into JSON for Forensic DNA & Shedder Paper Hub."
    )
    parser.add_argument("input_csv", type=Path, help="Path to SCImago CSV file")
    parser.add_argument(
        "--output",
        "-o",
        type=Path,
        default=Path("public/data/scimago_forensic.json"),
        help="Output JSON path (default: public/data/scimago_forensic.json)",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Export all Q1-Q4 journals instead of filtering to Forensic/Legal Medicine/Genetics/Toxicology/Criminalistics",
    )
    parser.add_argument(
        "--source-label",
        type=str,
        default=None,
        help="Optional custom source label for metadata header",
    )

    args = parser.parse_args(argv)
    if not args.input_csv.is_file():
        print(f"Error: input file not found: {args.input_csv}", file=sys.stderr)
        return 1

    payload = convert_scimago_csv(
        args.input_csv,
        include_all=args.all,
        source_label=args.source_label,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")

    counts = {q: 0 for q in ("Q1", "Q2", "Q3", "Q4")}
    for j in payload["journals"]:
        counts[j["quartile"]] += 1

    print(
        f"Wrote {len(payload['journals'])} journals to {args.output} "
        f"(Q1={counts['Q1']}, Q2={counts['Q2']}, Q3={counts['Q3']}, Q4={counts['Q4']})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
