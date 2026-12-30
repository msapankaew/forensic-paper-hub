#!/usr/bin/env python3
"""
Automated Data, Security & Script QA Audit for Forensic DNA & Shedder Paper Hub.

Checks:
1. public/data/scimago_forensic.json & public/data/tci_journals.json validity,
   non-empty fields, valid normalized ISSN formats, and presence of all 4 quartiles (Q1-Q4).
2. Zero occurrences of dangerouslySetInnerHTML, eval(, or hardcoded personal emails/secrets in src/.
3. scripts/convert_scimago_csv.py compiles cleanly (py_compile) and passes an end-to-end
   dry-run conversion against a temporary SCImago CSV fixture (cleaned up automatically).
"""

from __future__ import annotations

import json
import py_compile
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCIMAGO_JSON = ROOT / "public" / "data" / "scimago_forensic.json"
TCI_JSON = ROOT / "public" / "data" / "tci_journals.json"
DAILY_PICKS_JSON = ROOT / "public" / "data" / "daily_picks.json"
SRC_DIR = ROOT / "src"
CONVERTER_SCRIPT = ROOT / "scripts" / "convert_scimago_csv.py"

ISSN_REGEX = re.compile(r"^[0-9]{7}[0-9X]$")
DATE_ISO_REGEX = re.compile(r"^\d{4}-\d{2}-\d{2}$")
THAI_SCRIPT_REGEX = re.compile(r"[ก-๙]")
NOISE_REGEX = re.compile(
    r"\b(mycosphere|lignocellulosic|sordariomycetes|biomass)\b",
    re.IGNORECASE,
)
SECRET_LEAK_REGEX = re.compile(
    r"(api_key=|OPENALEX_API_KEY|VITE_OPENALEX_API_KEY|AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,})"
)
VALID_QUARTILES = {"Q1", "Q2", "Q3", "Q4"}
VALID_TCI_TIERS = {"TCI กลุ่ม 1", "TCI กลุ่ม 2"}
VALID_DAILY_PICKS_SOURCES = {"static", "fallback"}

FORBIDDEN_SRC_PATTERNS = [
    ("dangerouslySetInnerHTML", re.compile(r"dangerouslySetInnerHTML")),
    ("eval(", re.compile(r"\beval\s*\(")),
    ("public client API key (VITE_OPENALEX_API_KEY)", re.compile(r"VITE_OPENALEX_API_KEY")),
    (
        "hardcoded email",
        re.compile(r"[A-Za-z0-9._%+-]+@(?!example\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    ),
    (
        "hardcoded API key/secret",
        re.compile(r"(AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,})"),
    ),
]


def audit_scimago_dataset() -> list[str]:
    errors: list[str] = []
    if not SCIMAGO_JSON.is_file():
        return [f"Missing file: {SCIMAGO_JSON}"]

    data = json.loads(SCIMAGO_JSON.read_text(encoding="utf-8"))
    for header in ("source", "updatedAt", "journals"):
        if header not in data or not data[header]:
            errors.append(f"scimago_forensic.json missing or empty top-level field: {header}")

    journals = data.get("journals", [])
    if not isinstance(journals, list) or len(journals) < 24:
        errors.append(
            f"scimago_forensic.json must contain at least 24 journals (found {len(journals)})"
        )

    quartiles_seen: set[str] = set()
    for idx, j in enumerate(journals):
        title = j.get("title")
        issns = j.get("issns")
        issn_l = j.get("issn_l")
        quartile = j.get("quartile")
        categories = j.get("categories")
        is_core = j.get("isCoreForensic")

        if not isinstance(title, str) or not title.strip():
            errors.append(f"scimago_forensic.json[{idx}]: empty title")
        if quartile not in VALID_QUARTILES:
            errors.append(f"scimago_forensic.json[{idx}]: invalid quartile '{quartile}'")
        else:
            quartiles_seen.add(quartile)
        if not isinstance(categories, str) or not categories.strip():
            errors.append(f"scimago_forensic.json[{idx}]: empty categories")
        if not isinstance(is_core, bool):
            errors.append(f"scimago_forensic.json[{idx}]: isCoreForensic must be boolean")
        if not isinstance(issn_l, str) or not ISSN_REGEX.match(issn_l):
            errors.append(
                f"scimago_forensic.json[{idx}] ({title}): missing or invalid canonical issn_l '{issn_l}'"
            )
        if not isinstance(issns, list) or len(issns) == 0:
            errors.append(f"scimago_forensic.json[{idx}]: empty issns array")
        else:
            for issn in issns:
                if not isinstance(issn, str) or not ISSN_REGEX.match(issn):
                    errors.append(
                        f"scimago_forensic.json[{idx}] ({title}): invalid normalized ISSN '{issn}'"
                    )

    missing_quartiles = VALID_QUARTILES - quartiles_seen
    if missing_quartiles:
        errors.append(
            f"scimago_forensic.json missing quartiles: {sorted(missing_quartiles)}"
        )

    return errors


def audit_tci_dataset() -> list[str]:
    errors: list[str] = []
    if not TCI_JSON.is_file():
        return [f"Missing file: {TCI_JSON}"]

    data = json.loads(TCI_JSON.read_text(encoding="utf-8"))
    for header in ("source", "updatedAt", "journals"):
        if header not in data or not data[header]:
            errors.append(f"tci_journals.json missing or empty top-level field: {header}")

    journals = data.get("journals", [])
    if not isinstance(journals, list) or len(journals) == 0:
        errors.append("tci_journals.json must contain journals")

    tiers_seen: set[str] = set()
    for idx, j in enumerate(journals):
        title = j.get("title")
        issns = j.get("issns")
        issn_l = j.get("issn_l")
        tier = j.get("tier")

        if not isinstance(title, str) or not title.strip():
            errors.append(f"tci_journals.json[{idx}]: empty title")
        if tier not in VALID_TCI_TIERS:
            errors.append(f"tci_journals.json[{idx}]: invalid tier '{tier}'")
        else:
            tiers_seen.add(tier)
        if not isinstance(issn_l, str) or not ISSN_REGEX.match(issn_l):
            errors.append(
                f"tci_journals.json[{idx}] ({title}): missing or invalid canonical issn_l '{issn_l}'"
            )
        if not isinstance(issns, list) or len(issns) == 0:
            errors.append(f"tci_journals.json[{idx}]: empty issns array")
        else:
            for issn in issns:
                if not isinstance(issn, str) or not ISSN_REGEX.match(issn):
                    errors.append(
                        f"tci_journals.json[{idx}] ({title}): invalid normalized ISSN '{issn}'"
                    )

    missing_tiers = VALID_TCI_TIERS - tiers_seen
    if missing_tiers:
        errors.append(f"tci_journals.json missing TCI tiers: {sorted(missing_tiers)}")

    return errors


def audit_source_security() -> list[str]:
    errors: list[str] = []
    if not SRC_DIR.is_dir():
        return [f"Missing directory: {SRC_DIR}"]

    for path in sorted(SRC_DIR.rglob("*")):
        if not path.is_file() or path.suffix not in {".ts", ".tsx", ".js", ".jsx", ".css"}:
            continue
        content = path.read_text(encoding="utf-8")
        rel = path.relative_to(ROOT)
        for label, pattern in FORBIDDEN_SRC_PATTERNS:
            for match in pattern.finditer(content):
                line_no = content.count("\n", 0, match.start()) + 1
                errors.append(f"Security violation ({label}) in {rel}:{line_no}")

    return errors


def audit_converter_script() -> list[str]:
    errors: list[str] = []
    if not CONVERTER_SCRIPT.is_file():
        return [f"Missing script: {CONVERTER_SCRIPT}"]

    # 1. py_compile check
    try:
        py_compile.compile(str(CONVERTER_SCRIPT), doraise=True)
    except py_compile.PyCompileError as exc:
        errors.append(f"py_compile failed for {CONVERTER_SCRIPT}: {exc}")
        return errors

    # 2. Dry-run conversion test with temporary SCImago CSV fixture
    sample_csv = (
        "\ufeffRank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;Categories\n"
        "1;1001;Forensic Science International: Genetics;journal;1872-4973, 1878-0326;1,850;Q1;Genetics (Q1); Pathology and Forensic Medicine (Q1)\n"
        "2;1002;Egyptian Journal of Forensic Sciences;journal;2090-536x;0,550;Q2;Pathology and Forensic Medicine (Q2)\n"
        "3;1003;American Journal of Forensic Medicine and Pathology;journal;01957910;0,340;Q3;Pathology and Forensic Medicine (Q3)\n"
        "4;1004;Romanian Journal of Legal Medicine;journal;12218618;0,180;Q4;Pathology and Forensic Medicine (Q4)\n"
        "5;1005;Unrelated Culinary Review;journal;11112222;0,400;Q2;Food Science (Q2)\n"
        "6;1006;Journal Without Quartile;journal;33334444;0,100;-;Pathology and Forensic Medicine\n"
    )

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        csv_file = tmp_path / "mock_scimago.csv"
        out_filtered = tmp_path / "out_forensic.json"
        out_all = tmp_path / "out_all.json"
        csv_file.write_text(sample_csv, encoding="utf-8")

        # Default domain-filtered run
        res_filtered = subprocess.run(
            [
                sys.executable,
                str(CONVERTER_SCRIPT),
                str(csv_file),
                "--output",
                str(out_filtered),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if res_filtered.returncode != 0:
            errors.append(
                f"convert_scimago_csv.py filtered run failed: {res_filtered.stderr}"
            )
            return errors

        filtered_data = json.loads(out_filtered.read_text(encoding="utf-8"))
        filtered_journals = filtered_data.get("journals", [])
        if len(filtered_journals) != 4:
            errors.append(
                f"Expected 4 forensic journals from mock CSV, got {len(filtered_journals)}"
            )
        seen_q = {j["quartile"] for j in filtered_journals}
        if seen_q != VALID_QUARTILES:
            errors.append(f"Mock CSV filtered output missing quartiles: {VALID_QUARTILES - seen_q}")
        # Check lowercase x normalization
        egypt = next(
            (j for j in filtered_journals if "Egyptian" in j["title"]), None
        )
        if not egypt or egypt["issns"] != ["2090536X"]:
            errors.append(f"Expected normalized ISSN ['2090536X'] for Egyptian journal, got {egypt}")

        # --all flag run
        res_all = subprocess.run(
            [
                sys.executable,
                str(CONVERTER_SCRIPT),
                str(csv_file),
                "--all",
                "--output",
                str(out_all),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if res_all.returncode != 0:
            errors.append(f"convert_scimago_csv.py --all run failed: {res_all.stderr}")
            return errors

        all_data = json.loads(out_all.read_text(encoding="utf-8"))
        if len(all_data.get("journals", [])) != 5:
            errors.append(
                f"Expected 5 Q1-Q4 journals with --all flag, got {len(all_data.get('journals', []))}"
            )

    return errors


def audit_daily_picks_snapshot() -> list[str]:
    """Verify public/data/daily_picks.json exists, is valid, has 5 EN + 5 TH (3 ThaiJO Thai-script + 2 other), 0 noise, and 0 leaked secrets."""
    errors: list[str] = []
    if not DAILY_PICKS_JSON.is_file():
        return [f"Missing file: {DAILY_PICKS_JSON}"]

    raw = DAILY_PICKS_JSON.read_text(encoding="utf-8")

    # Secret leak scan on raw file text
    for match in SECRET_LEAK_REGEX.finditer(raw):
        errors.append(
            f"daily_picks.json contains forbidden secret/key pattern: {match.group(0)[:24]}"
        )

    try:
        data = json.loads(raw)
    except Exception as exc:
        return errors + [f"daily_picks.json is not valid JSON: {exc}"]

    if not isinstance(data, dict):
        return errors + ["daily_picks.json root must be a JSON object"]

    date_iso = data.get("dateISO")
    if not isinstance(date_iso, str) or not DATE_ISO_REGEX.match(date_iso):
        errors.append(f"daily_picks.json invalid dateISO: {date_iso!r}")

    date_th = data.get("dateTH")
    if not isinstance(date_th, str) or not date_th.strip():
        errors.append("daily_picks.json missing non-empty dateTH")

    generated_at = data.get("generatedAt")
    if not isinstance(generated_at, str) or not generated_at.strip():
        errors.append("daily_picks.json missing non-empty generatedAt")

    source = data.get("source")
    if source not in VALID_DAILY_PICKS_SOURCES:
        errors.append(
            f"daily_picks.json invalid source {source!r} (expected one of {sorted(VALID_DAILY_PICKS_SOURCES)})"
        )

    en_papers = data.get("enPapers")
    th_papers = data.get("thPapers")

    if not isinstance(en_papers, list) or len(en_papers) != 5:
        errors.append(
            f"daily_picks.json must contain exactly 5 enPapers (found {len(en_papers) if isinstance(en_papers, list) else type(en_papers).__name__})"
        )
        en_papers = []

    if not isinstance(th_papers, list) or len(th_papers) != 5:
        errors.append(
            f"daily_picks.json must contain exactly 5 thPapers (found {len(th_papers) if isinstance(th_papers, list) else type(th_papers).__name__})"
        )
        th_papers = []

    # Verify first 3 TH papers have Thai script + tci-thaijo.org URL
    for idx, paper in enumerate(th_papers[:3]):
        title = paper.get("title") if isinstance(paper, dict) else ""
        url = paper.get("resolvedUrl") if isinstance(paper, dict) else ""
        bucket = paper.get("langBucket") if isinstance(paper, dict) else ""
        if not isinstance(title, str) or not THAI_SCRIPT_REGEX.search(title):
            errors.append(
                f"daily_picks.json thPapers[{idx}] must have a Thai-script title (got {title!r})"
            )
        if not isinstance(url, str) or "tci-thaijo.org" not in url:
            errors.append(
                f"daily_picks.json thPapers[{idx}] must link to tci-thaijo.org (got {url!r})"
            )
        if bucket != "th-thaijo":
            errors.append(
                f"daily_picks.json thPapers[{idx}] expected langBucket='th-thaijo' (got {bucket!r})"
            )

    for idx, paper in enumerate(th_papers[3:5], start=3):
        bucket = paper.get("langBucket") if isinstance(paper, dict) else ""
        if bucket != "th-other":
            errors.append(
                f"daily_picks.json thPapers[{idx}] expected langBucket='th-other' (got {bucket!r})"
            )

    # Anti-noise & link hygiene across all 10 picks
    for pool_name, pool_list in (("enPapers", en_papers), ("thPapers", th_papers)):
        seen_ids: set[str] = set()
        for idx, paper in enumerate(pool_list):
            if not isinstance(paper, dict):
                errors.append(f"daily_picks.json {pool_name}[{idx}] must be an object")
                continue
            pid = paper.get("id")
            title = paper.get("title") or ""
            journal = paper.get("journalName") or ""
            abstract = paper.get("abstractText") or ""
            url = paper.get("resolvedUrl") or ""
            if not isinstance(pid, str) or not pid.strip():
                errors.append(f"daily_picks.json {pool_name}[{idx}] missing id")
            elif pid in seen_ids:
                errors.append(f"daily_picks.json {pool_name}[{idx}] duplicate id: {pid}")
            else:
                seen_ids.add(pid)
            if not isinstance(url, str) or not url.startswith("https://"):
                errors.append(
                    f"daily_picks.json {pool_name}[{idx}] invalid resolvedUrl: {url!r}"
                )
            haystack = f"{title} {journal} {abstract}"
            noise_match = NOISE_REGEX.search(haystack)
            if noise_match:
                errors.append(
                    f"daily_picks.json {pool_name}[{idx}] contains off-topic noise '{noise_match.group(0)}' in {title!r}"
                )

    return errors


def audit_build_artifacts() -> list[str]:
    """Verify dist/_headers, dist/version.json, and dist/data/daily_picks.json when a production build exists."""
    errors: list[str] = []
    dist_dir = ROOT / "dist"
    if not dist_dir.is_dir():
        return []

    headers_path = dist_dir / "_headers"
    if not headers_path.is_file():
        errors.append("Missing build artifact: dist/_headers")
    else:
        headers_text = headers_path.read_text(encoding="utf-8")
        for required_rule in ("/version.json", "/data/*", "/assets/*"):
            if required_rule not in headers_text:
                errors.append(
                    f"dist/_headers missing required cache rule for '{required_rule}'"
                )

    version_path = dist_dir / "version.json"
    if not version_path.is_file():
        errors.append("Missing build artifact: dist/version.json")
    else:
        try:
            payload = json.loads(version_path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"dist/version.json is not valid JSON: {exc}")
        else:
            build_id = payload.get("buildId") if isinstance(payload, dict) else None
            if not isinstance(build_id, str) or not build_id.strip():
                errors.append(
                    f"dist/version.json must contain a non-empty string 'buildId' (got {build_id!r})"
                )

    dist_daily_picks = dist_dir / "data" / "daily_picks.json"
    if not dist_daily_picks.is_file():
        errors.append("Missing build artifact: dist/data/daily_picks.json")

    return errors


def main() -> int:
    checks = [
        ("SCImago Q1-Q4 Dataset", audit_scimago_dataset),
        ("TCI Journals Dataset", audit_tci_dataset),
        ("Daily Curated Picks Static Snapshot", audit_daily_picks_snapshot),
        ("Source Security Scan", audit_source_security),
        ("SCImago CSV Converter Dry-Run", audit_converter_script),
        ("Build Artifacts (dist/_headers, dist/version.json & dist/data/daily_picks.json)", audit_build_artifacts),
    ]

    all_errors: list[str] = []
    for name, fn in checks:
        errs = fn()
        if errs:
            print(f"[FAIL] {name}")
            for err in errs:
                print(f"  - {err}")
            all_errors.extend(errs)
        else:
            print(f"[PASS] {name}")

    if all_errors:
        print(f"\nQA Audit FAILED with {len(all_errors)} issue(s).")
        return 1

    print(f"\nQA Audit PASSED (all {len(checks)} suites verified with 0 issues).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
