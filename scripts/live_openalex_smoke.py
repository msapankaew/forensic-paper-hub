#!/usr/bin/env python3
"""
Live OpenAlex API Smoke Test (Real HTTP requests, NOT mocked).

Tests:
  - All 6 International topic preset queries in BOTH:
      1) All Papers mode
      2) Forensic Journals Only mode (capped to max 40 isCoreForensic ISSNs)
  - Thai tab live query (authorships.institutions.country_code:TH)

Verifies:
  - HTTP 200 responses
  - Non-empty results
  - Valid https:// / http:// DOI or landing URLs
  - Readable reconstructed abstracts from abstract_inverted_index
  - Safe URL length (< 2048 chars) to prevent HTTP 400 / 414 URI Too Long

Optional environment variables (never hardcoded):
  - OPENALEX_API_KEY   (free key from https://help.openalex.org/api/authentication/)
  - OPENALEX_MAILTO    (institutional email for polite pool)

Usage:
  python3 scripts/live_openalex_smoke.py
  python3 scripts/live_openalex_smoke.py --delay 0.5
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCIMAGO_PATH = ROOT / "public" / "data" / "scimago_forensic.json"
OPENALEX_WORKS_URL = "https://api.openalex.org/works"
USER_AGENT = (
    "ForensicPaperHub-LiveSmoke/1.0 "
    "(+https://github.com/msapankaew/forensic-paper-hub)"
)
MAX_FORENSIC_FILTER_ISSNS = 40
MAX_SAFE_URL_LENGTH = 2048

TOPIC_PRESETS = [
    (
        "1. Shedder Status & Deposition",
        '("shedder status" OR "shedder propensity" OR "DNA shedding" OR "cellular deposition") AND ("touch DNA" OR "trace DNA" OR "forensic")',
    ),
    (
        "2. Latent / Touch DNA Visualization",
        '("latent DNA" OR "touch DNA" OR "trace DNA") AND ("fluorescent dye" OR "nucleic acid dye" OR "Diamond Dye" OR "visualization" OR "visualisation" OR "staining")',
    ),
    (
        "3. Sample Collection & Evidence",
        '("touch DNA" OR "trace DNA" OR "latent DNA") AND ("swab" OR "double swab" OR "tape-lift" OR "adhesive tape" OR "fingermark" OR "fingerprint" OR "lip-print")',
    ),
    (
        "4. Direct PCR & DNA Extraction",
        '("direct PCR" OR "DNA extraction" OR "low template DNA" OR "minimum cells" OR "STR profiling") AND ("touch DNA" OR "trace DNA" OR "forensic")',
    ),
    (
        "5. DNA Transfer & Persistence",
        '("DNA transfer" OR "secondary transfer" OR "DNA persistence" OR "DNA prevalence" OR "activity level") AND ("forensic" OR "trace DNA" OR "STR")',
    ),
    (
        "6. MPS, Phenotyping & Wildlife DNA",
        '("massively parallel sequencing" OR "forensic DNA phenotyping" OR "ancestry informative SNP" OR "wildlife forensic") AND ("forensic DNA" OR "touch DNA" OR "trace DNA")',
    ),
]

THAI_BASE_QUERY = '("forensic" OR "DNA" OR "STR" OR "touch DNA" OR "trace DNA")'


def load_capped_core_issns() -> list[str]:
    data = json.loads(SCIMAGO_PATH.read_text(encoding="utf-8"))
    seen: set[str] = set()
    issns: list[str] = []
    for journal in data.get("journals", []):
        if not journal.get("isCoreForensic"):
            continue
        for raw in journal.get("issns", []):
            norm = re.sub(r"[\s-]", "", raw).upper()
            if len(norm) == 8:
                hy = f"{norm[:4]}-{norm[4:]}"
                if hy not in seen:
                    seen.add(hy)
                    issns.append(hy)
                    if len(issns) >= MAX_FORENSIC_FILTER_ISSNS:
                        return issns
    return issns


def reconstruct_abstract(inverted: dict | None) -> str | None:
    if not isinstance(inverted, dict) or not inverted:
        return None
    pairs: list[tuple[int, str]] = []
    for word, positions in inverted.items():
        if isinstance(positions, list):
            for pos in positions:
                if isinstance(pos, int) and pos >= 0:
                    pairs.append((pos, word))
    if not pairs:
        return None
    pairs.sort(key=lambda x: x[0])
    return " ".join(w for _, w in pairs).strip() or None


def is_valid_http_url(url: str | None) -> bool:
    if not url or not isinstance(url, str):
        return False
    parsed = urllib.parse.urlparse(url.strip())
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def build_query_url(
    search: str,
    filters: list[str],
    sort: str,
    api_key: str,
    mailto: str,
) -> str:
    params: dict[str, str] = {
        "search": search,
        "sort": sort,
        "page": "1",
        "per-page": "10",
    }
    if filters:
        params["filter"] = ",".join(filters)
    if mailto:
        params["mailto"] = mailto
    if api_key:
        params["api_key"] = api_key
    return f"{OPENALEX_WORKS_URL}?{urllib.parse.urlencode(params)}"


def run_single_check(
    label: str,
    url: str,
) -> dict:
    url_len = len(url)
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            status = resp.status
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw_err = exc.read().decode("utf-8", errors="ignore")
        try:
            err_json = json.loads(raw_err)
        except Exception:
            err_json = {"raw": raw_err[:300]}
        return {
            "label": label,
            "status": exc.code,
            "url_length": url_len,
            "count": 0,
            "returned": 0,
            "valid_urls": 0,
            "readable_abstracts": 0,
            "error": err_json,
        }
    except Exception as exc:
        return {
            "label": label,
            "status": 0,
            "url_length": url_len,
            "count": 0,
            "returned": 0,
            "valid_urls": 0,
            "readable_abstracts": 0,
            "error": {"message": str(exc)},
        }

    results = body.get("results", [])
    valid_urls = 0
    readable_abstracts = 0
    for w in results:
        doi = w.get("doi")
        landing = (w.get("primary_location") or {}).get("landing_page_url")
        if is_valid_http_url(doi) or is_valid_http_url(landing):
            valid_urls += 1
        abs_text = reconstruct_abstract(w.get("abstract_inverted_index"))
        if abs_text and len(abs_text) >= 20:
            readable_abstracts += 1

    return {
        "label": label,
        "status": status,
        "url_length": url_len,
        "count": (body.get("meta") or {}).get("count", 0),
        "returned": len(results),
        "valid_urls": valid_urls,
        "readable_abstracts": readable_abstracts,
        "error": None,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Live OpenAlex API smoke test.")
    parser.add_argument(
        "--delay",
        type=float,
        default=0.35,
        help="Polite delay between requests in seconds (default: 0.35)",
    )
    parser.add_argument(
        "--json-out",
        type=Path,
        default=None,
        help="Optional path to write structured JSON results",
    )
    args = parser.parse_args(argv)

    api_key = os.environ.get("OPENALEX_API_KEY", "").strip()
    mailto = os.environ.get("OPENALEX_MAILTO", "").strip()
    core_issns = load_capped_core_issns()
    issn_filter = f"primary_location.source.issn:{'|'.join(core_issns)}"

    print(
        f"Live OpenAlex Smoke Test | core_issns={len(core_issns)} (cap={MAX_FORENSIC_FILTER_ISSNS}) "
        f"| api_key={'set' if api_key else 'unset'} | mailto={'set' if mailto else 'unset'}"
    )

    test_cases: list[tuple[str, str]] = []
    for name, query in TOPIC_PRESETS:
        test_cases.append(
            (
                f"{name} [All Papers]",
                build_query_url(query, [], "relevance_score:desc", api_key, mailto),
            )
        )
        test_cases.append(
            (
                f"{name} [Forensic Only]",
                build_query_url(query, [issn_filter], "relevance_score:desc", api_key, mailto),
            )
        )

    test_cases.append(
        (
            "Thai Tab (OpenAlex TH: country_code:TH)",
            build_query_url(
                THAI_BASE_QUERY,
                ["authorships.institutions.country_code:TH"],
                "publication_date:desc",
                api_key,
                mailto,
            ),
        )
    )

    # First verify every generated URL stays well under safe HTTP length limits
    max_len = max(len(u) for _, u in test_cases)
    print(f"Verified URL lengths across {len(test_cases)} queries: max={max_len} chars (limit={MAX_SAFE_URL_LENGTH})")
    if max_len > MAX_SAFE_URL_LENGTH:
        print(f"[FAIL] URL length {max_len} exceeds safe limit {MAX_SAFE_URL_LENGTH}!", file=sys.stderr)
        return 1

    outcomes: list[dict] = []
    daily_budget_exhausted = False

    for idx, (label, url) in enumerate(test_cases):
        if daily_budget_exhausted:
            outcomes.append(
                {
                    "label": label,
                    "status": 429,
                    "url_length": len(url),
                    "count": 0,
                    "returned": 0,
                    "valid_urls": 0,
                    "readable_abstracts": 0,
                    "error": {"reason": "daily_budget_skipped_after_first_429"},
                }
            )
            continue

        res = run_single_check(label, url)
        outcomes.append(res)

        if res["status"] == 200:
            print(
                f"[PASS] {label} -> HTTP 200 | total={res['count']:,} | "
                f"returned={res['returned']} | valid_urls={res['valid_urls']}/{res['returned']} | "
                f"abstracts={res['readable_abstracts']}/{res['returned']} | url_len={res['url_length']}"
            )
        else:
            err = res["error"] or {}
            reason = err.get("reason") if isinstance(err, dict) else str(err)
            print(
                f"[FAIL] {label} -> HTTP {res['status']} | reason={reason} | url_len={res['url_length']}"
            )
            if res["status"] == 429 and isinstance(err, dict) and err.get("reason") == "daily_budget":
                print(
                    "  Note: OpenAlex shared-IP anonymous daily budget is $0 remaining "
                    f"(retryAfter={err.get('retryAfter')}s). Set OPENALEX_API_KEY env var for dedicated free quota. "
                    "Skipping remaining requests to respect rate limits."
                )
                daily_budget_exhausted = True

        if idx < len(test_cases) - 1 and not daily_budget_exhausted:
            time.sleep(args.delay)

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(outcomes, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    passed = [
        o for o in outcomes if o["status"] == 200 and o["returned"] > 0 and o["valid_urls"] > 0
    ]
    print(f"\nLive Smoke Summary: {len(passed)}/{len(outcomes)} queries passed.")

    if daily_budget_exhausted:
        return 2
    if len(passed) != len(outcomes):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
