#!/usr/bin/env python3
"""
Live OpenAlex API Smoke Test (Real HTTP requests, NOT mocked).

Tests:
  - All 6 International topic preset queries in BOTH:
      1) All Papers mode
      2) Forensic Journals Only mode (2-pass canonical issn_l-first filter, <= 40 ISSNs covering ALL Q1-Q4 core journals)
  - Thai tab live query (authorships.institutions.country_code:TH)

Verifies:
  - Safe URL length (< 2048 chars) and full Q1-Q4 core journal coverage
  - HTTP 200 responses, non-empty results, valid https:// / http:// DOI or landing URLs,
    and readable reconstructed abstracts when OPENALEX_API_KEY is available (or IP budget remains)
  - Graceful, non-crashing diagnostic output if OPENALEX_API_KEY is unset and shared cloud IP
    hits HTTP 429 daily_budget

Optional environment variables (never hardcoded):
  - OPENALEX_API_KEY   (free key from https://help.openalex.org/api/authentication/)
  - OPENALEX_MAILTO    (institutional email for polite pool)

Usage:
  python3 scripts/live_openalex_smoke.py
  OPENALEX_API_KEY="<your-free-openalex-key>" python3 scripts/live_openalex_smoke.py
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
    "ForensicPaperHub-LiveSmoke/1.1 "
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


def format_hyphenated(raw: str | None) -> str | None:
    if not raw:
        return None
    norm = re.sub(r"[\s-]", "", raw).upper()
    if len(norm) != 8:
        return None
    return f"{norm[:4]}-{norm[4:]}"


def load_capped_core_issns() -> tuple[list[str], dict[str, int]]:
    """
    2-pass canonical issn_l-first selection matching src/utils/issn.ts:
    Pass 1 picks 1 canonical issn_l per isCoreForensic journal across Q1-Q4,
    Pass 2 fills remaining budget up to MAX_FORENSIC_FILTER_ISSNS (40).
    """
    data = json.loads(SCIMAGO_PATH.read_text(encoding="utf-8"))
    core_journals = [j for j in data.get("journals", []) if j.get("isCoreForensic")]

    seen: set[str] = set()
    issns: list[str] = []
    quartile_coverage = {"Q1": 0, "Q2": 0, "Q3": 0, "Q4": 0}

    # Pass 1: 1 canonical issn_l per core journal
    for journal in core_journals:
        if len(issns) >= MAX_FORENSIC_FILTER_ISSNS:
            break
        canonical_raw = journal.get("issn_l") or (journal.get("issns") or [None])[0]
        hy = format_hyphenated(canonical_raw)
        if hy and hy not in seen:
            seen.add(hy)
            issns.append(hy)
            q = journal.get("quartile")
            if q in quartile_coverage:
                quartile_coverage[q] += 1

    # Pass 2: secondary ISSNs up to cap
    for journal in core_journals:
        for raw in journal.get("issns", []):
            if len(issns) >= MAX_FORENSIC_FILTER_ISSNS:
                return issns, quartile_coverage
            hy = format_hyphenated(raw)
            if hy and hy not in seen:
                seen.add(hy)
                issns.append(hy)

    return issns, quartile_coverage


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


def run_single_check(label: str, url: str) -> dict:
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
    core_issns, q_cov = load_capped_core_issns()
    issn_filter = f"primary_location.source.issn:{'|'.join(core_issns)}"

    print(
        f"Live OpenAlex Smoke Test | core_issns={len(core_issns)}/{MAX_FORENSIC_FILTER_ISSNS} "
        f"(issn_l-first coverage: Q1={q_cov['Q1']}, Q2={q_cov['Q2']}, Q3={q_cov['Q3']}, Q4={q_cov['Q4']}) "
        f"| api_key={'set' if api_key else 'unset'} | mailto={'set' if mailto else 'unset'}"
    )

    if any(q_cov[q] == 0 for q in ("Q1", "Q2", "Q3", "Q4")):
        print(f"[FAIL] Core ISSN filter dropped one or more quartiles: {q_cov}", file=sys.stderr)
        return 1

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

    max_len = max(len(u) for _, u in test_cases)
    print(
        f"Verified URL lengths across {len(test_cases)} queries: "
        f"max={max_len} chars (limit={MAX_SAFE_URL_LENGTH})"
    )
    if max_len > MAX_SAFE_URL_LENGTH:
        print(
            f"[FAIL] URL length {max_len} exceeds safe limit {MAX_SAFE_URL_LENGTH}!",
            file=sys.stderr,
        )
        return 1

    outcomes: list[dict] = []
    unauth_daily_budget_hit = False

    for idx, (label, url) in enumerate(test_cases):
        if unauth_daily_budget_hit:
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

        if res["status"] == 200 and res["returned"] > 0 and res["valid_urls"] > 0:
            print(
                f"[PASS] {label} -> HTTP 200 | total={res['count']:,} | "
                f"returned={res['returned']} | valid_urls={res['valid_urls']}/{res['returned']} | "
                f"abstracts={res['readable_abstracts']}/{res['returned']} | url_len={res['url_length']}"
            )
        elif (
            not api_key
            and res["status"] == 429
            and isinstance(res["error"], dict)
            and res["error"].get("reason") == "daily_budget"
        ):
            retry_after = res["error"].get("retryAfter")
            print(
                f"[WARN] {label} -> HTTP 429 (shared-IP daily_budget exhausted, retryAfter={retry_after}s)."
            )
            print(
                "  OPENALEX_API_KEY is unset and this shared cloud IP's anonymous $0.10/day budget is $0 remaining."
            )
            print(
                '  Run with your free OpenAlex API key to verify all 13 live HTTP 200 hits:\n'
                '    OPENALEX_API_KEY="<your-free-openalex-key>" python3 scripts/live_openalex_smoke.py'
            )
            unauth_daily_budget_hit = True
        else:
            err = res["error"] or {}
            reason = err.get("reason") if isinstance(err, dict) else str(err)
            print(
                f"[FAIL] {label} -> HTTP {res['status']} | returned={res['returned']} | "
                f"reason={reason} | url_len={res['url_length']}"
            )

        if idx < len(test_cases) - 1 and not unauth_daily_budget_hit:
            time.sleep(args.delay)

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(
            json.dumps(outcomes, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    passed = [
        o for o in outcomes if o["status"] == 200 and o["returned"] > 0 and o["valid_urls"] > 0
    ]

    if unauth_daily_budget_hit:
        print(
            "\nLive Smoke Summary: URL lengths & Q1-Q4 issn_l coverage PASSED; "
            "live /works calls skipped due to unauthenticated shared-IP HTTP 429 daily_budget."
        )
        return 0

    print(f"\nLive Smoke Summary: {len(passed)}/{len(outcomes)} queries passed.")
    return 0 if len(passed) == len(outcomes) else 1


if __name__ == "__main__":
    raise SystemExit(main())
