#!/usr/bin/env python3
"""
Verify journal ISSNs and canonical linking ISSNs (issn_l) in
public/data/scimago_forensic.json and public/data/tci_journals.json
against the live OpenAlex Sources API (https://api.openalex.org/sources/issn:<ISSN>),
with Crossref Journals API fallback for unmatched/404 ISSNs.

Supports optional OPENALEX_API_KEY env var for OpenAlex title-search fallback.

Usage:
  python3 scripts/verify_issns.py --strict
  python3 scripts/verify_issns.py --write-issn-l
  python3 scripts/verify_issns.py --verbose
"""

from __future__ import annotations

import argparse
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCIMAGO_PATH = ROOT / "public" / "data" / "scimago_forensic.json"
TCI_PATH = ROOT / "public" / "data" / "tci_journals.json"
OPENALEX_SOURCES_BASE = "https://api.openalex.org/sources"
CROSSREF_JOURNALS_BASE = "https://api.crossref.org/journals"
USER_AGENT = (
    "ForensicPaperHub-ISSN-Verifier/1.1 "
    "(+https://github.com/msapankaew/forensic-paper-hub)"
)
ISSN_RE = re.compile(r"^[0-9]{7}[0-9X]$")


def normalize_issn(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = re.sub(r"[\s-]", "", raw).upper()
    return cleaned if ISSN_RE.match(cleaned) else None


def hyphenate_issn(norm: str) -> str:
    return f"{norm[:4]}-{norm[4:]}"


def fetch_json(url: str, retries: int = 3) -> tuple[int, dict | None]:
    for attempt in range(retries):
        req = urllib.request.Request(
            url,
            headers={
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return 404, None
            if exc.code == 429:
                body = exc.read().decode("utf-8", errors="ignore")
                try:
                    parsed = json.loads(body)
                except Exception:
                    parsed = {"message": body}
                if parsed.get("reason") == "daily_budget":
                    return 429, parsed
                if attempt < retries - 1:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                return 429, parsed
            if attempt < retries - 1:
                time.sleep(1.0 * (attempt + 1))
                continue
            return exc.code, None
        except (urllib.error.URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(1.0 * (attempt + 1))
                continue
            return 0, None
    return 0, None


def clean_search_title(title: str) -> str:
    english_paren = re.search(r"\(([A-Za-z][^)]+)\)", title)
    if english_paren and not re.match(r"^[A-Za-z]", title.strip()):
        return english_paren.group(1).strip()
    no_paren = re.sub(r"\s*\([^)]*\)\s*", " ", title).strip()
    return no_paren or title


def extract_oa_issns(source: dict) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()
    for raw in [source.get("issn_l")] + (source.get("issn") or []):
        norm = normalize_issn(raw)
        if norm and norm not in seen:
            seen.add(norm)
            found.append(norm)
    return found


def lookup_openalex_by_issn(issn_norm: str, api_key: str) -> tuple[int, dict | None]:
    hy = hyphenate_issn(issn_norm)
    url = f"{OPENALEX_SOURCES_BASE}/issn:{hy}"
    if api_key:
        url += f"?{urllib.parse.urlencode({'api_key': api_key})}"
    return fetch_json(url)


def lookup_candidates_by_title(title: str, api_key: str) -> list[dict]:
    search_term = clean_search_title(title)
    candidates: list[dict] = []

    if api_key:
        params = {"search": search_term, "per-page": 3, "api_key": api_key}
        status, data = fetch_json(
            f"{OPENALEX_SOURCES_BASE}?{urllib.parse.urlencode(params)}"
        )
        if status == 200 and data:
            for src in data.get("results", []):
                candidates.append(
                    {
                        "via": "openalex",
                        "display_name": src.get("display_name"),
                        "issn_l": normalize_issn(src.get("issn_l")),
                        "issns": extract_oa_issns(src),
                        "works_count": src.get("works_count", 0),
                    }
                )
            return candidates

    cr_url = f"{CROSSREF_JOURNALS_BASE}?{urllib.parse.urlencode({'query': search_term, 'rows': 3})}"
    status, data = fetch_json(cr_url)
    if status == 200 and data:
        for item in data.get("message", {}).get("items", []):
            issns = [
                n for n in (normalize_issn(i) for i in item.get("ISSN", [])) if n
            ]
            candidates.append(
                {
                    "via": "crossref",
                    "display_name": item.get("title"),
                    "issn_l": issns[0] if issns else None,
                    "issns": issns,
                    "works_count": item.get("counts", {}).get("total-dois", 0),
                }
            )
    return candidates


def verify_journal(journal: dict, delay: float, api_key: str) -> dict:
    title = journal["title"]
    local_issns = [
        n for n in (normalize_issn(i) for i in journal.get("issns", [])) if n
    ]
    local_issn_l = normalize_issn(journal.get("issn_l"))

    matched_sources: list[dict] = []
    bad_issns: list[str] = []

    for issn in local_issns:
        status, src = lookup_openalex_by_issn(issn, api_key)
        time.sleep(delay)
        if status == 200 and src:
            matched_sources.append(src)
        else:
            bad_issns.append(issn)

    if matched_sources:
        best = max(matched_sources, key=lambda s: s.get("works_count", 0))
        oa_issns = extract_oa_issns(best)
        oa_issn_l = normalize_issn(best.get("issn_l")) or (
            oa_issns[0] if oa_issns else None
        )
        missing_in_local = [i for i in oa_issns if i not in local_issns]
        issn_l_mismatch = bool(oa_issn_l and local_issn_l != oa_issn_l)
        return {
            "title": title,
            "status": "verified",
            "matched_source": best.get("display_name"),
            "works_count": best.get("works_count", 0),
            "local_issns": local_issns,
            "local_issn_l": local_issn_l,
            "oa_issns": oa_issns,
            "oa_issn_l": oa_issn_l,
            "missing_in_local": missing_in_local,
            "bad_local_issns": bad_issns,
            "issn_l_mismatch": issn_l_mismatch,
        }

    candidates = lookup_candidates_by_title(title, api_key)
    time.sleep(delay)
    return {
        "title": title,
        "status": "unmatched_issn",
        "matched_source": None,
        "works_count": 0,
        "local_issns": local_issns,
        "local_issn_l": local_issn_l,
        "oa_issns": [],
        "oa_issn_l": None,
        "bad_local_issns": bad_issns,
        "issn_l_mismatch": True,
        "candidates": candidates,
    }


def verify_dataset(
    path: Path,
    label: str,
    delay: float,
    verbose: bool,
    api_key: str,
    write_issn_l: bool,
) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    journals = data.get("journals", [])
    verified = 0
    diffs = 0
    unmatched = 0
    updated_count = 0

    print(f"\n=== Verifying {label} ({len(journals)} journals) ===")
    for j in journals:
        res = verify_journal(j, delay=delay, api_key=api_key)
        if res["status"] == "verified":
            verified += 1
            if write_issn_l and res["oa_issn_l"]:
                if j.get("issn_l") != res["oa_issn_l"]:
                    j["issn_l"] = res["oa_issn_l"]
                    updated_count += 1
                    res["local_issn_l"] = res["oa_issn_l"]
                    res["issn_l_mismatch"] = False

            has_diff = bool(
                res["missing_in_local"]
                or res["bad_local_issns"]
                or res["issn_l_mismatch"]
            )
            if has_diff:
                diffs += 1
                print(
                    f"[DIFF] {res['title']} -> OA: '{res['matched_source']}' "
                    f"(works={res['works_count']}) | issn_l: local={res['local_issn_l']} oa={res['oa_issn_l']} | "
                    f"missing={res['missing_in_local']} | bad={res['bad_local_issns']}"
                )
            elif verbose:
                print(
                    f"[OK]   {res['title']} -> OA: '{res['matched_source']}' "
                    f"(works={res['works_count']}) | issn_l={res['local_issn_l']} | issns={res['local_issns']}"
                )
        else:
            unmatched += 1
            print(
                f"[MISS] {res['title']} | local={res['local_issns']} | "
                f"candidates={res['candidates']}"
            )

    if write_issn_l and updated_count > 0:
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(f"Updated canonical issn_l for {updated_count} journal(s) in {path.name}.")

    print(
        f"Summary ({label}): verified={verified}/{len(journals)}, "
        f"issn_diffs={diffs}, unmatched={unmatched}"
    )
    return {
        "label": label,
        "total": len(journals),
        "verified": verified,
        "diffs": diffs,
        "unmatched": unmatched,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Verify journal ISSNs and canonical issn_l against live OpenAlex Sources API."
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=0.1,
        help="Polite delay between requests in seconds (default: 0.1)",
    )
    parser.add_argument(
        "--verbose", "-v", action="store_true", help="Print every verified journal"
    )
    parser.add_argument(
        "--write-issn-l",
        action="store_true",
        help="Write OpenAlex canonical issn_l into scimago_forensic.json and tci_journals.json",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit non-zero if any journal has missing/bad ISSNs or issn_l mismatch",
    )
    args = parser.parse_args(argv)
    api_key = os.environ.get("OPENALEX_API_KEY", "").strip()

    sc = verify_dataset(
        SCIMAGO_PATH,
        "SCImago Forensic Q1-Q4",
        args.delay,
        args.verbose,
        api_key,
        args.write_issn_l,
    )
    tci = verify_dataset(
        TCI_PATH,
        "TCI Thai Journals",
        args.delay,
        args.verbose,
        api_key,
        args.write_issn_l,
    )

    total_verified = sc["verified"] + tci["verified"]
    total_journals = sc["total"] + tci["total"]
    total_diffs = sc["diffs"] + tci["diffs"]
    total_unmatched = sc["unmatched"] + tci["unmatched"]
    print(
        f"\nOverall: verified={total_verified}/{total_journals}, "
        f"diffs={total_diffs}, unmatched={total_unmatched}"
    )

    if total_unmatched > 0:
        return 1
    if args.strict and total_diffs > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
