"""Build RWE Genie's public search data from the teacher-supplied archive catalogue.

Usage: python scripts/import-rwe-archives.py INPUT.xlsx rwe-archive-catalogue.js
The original workbook and unverified transcription text remain private.
"""

import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlparse

from openpyxl import load_workbook


ARCHIVE_SOURCES = {
    "RWE Archive - Micro .pdf": "archiveMicro",
    "RWE Archive - Macro.pdf": "archiveMacro",
    "RWE Archive - Global.pdf": "archiveGlobal",
}


def field(value):
    return str(value).strip() if value is not None else ""


def url(value):
    value = field(value)
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError(f"Invalid public source URL: {value[:100]}")
    return value


def units(value):
    result = [int(part.strip()) for part in field(value).split(",")]
    if not result or any(unit not in (1, 2, 3, 4) for unit in result):
        raise ValueError(f"Invalid IB units: {value}")
    return result


def extract(workbook_path):
    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    archive = workbook["Archive cases"]
    reviewed = workbook["Reviewed cases"]
    if list(next(archive.iter_rows(min_row=3, max_row=3, values_only=True))[:3]) != [
        "ID", "Case / event / policy", "Economy / place"
    ] or list(next(reviewed.iter_rows(min_row=3, max_row=3, values_only=True))[:3]) != [
        "ID", "Case", "Place"
    ]:
        raise ValueError("Catalogue columns changed; review the import mapping.")

    cases = []
    for row in archive.iter_rows(min_row=4, values_only=True):
        if not row[0]:
            continue
        # The earlier archive's claim that NZ abolished minimum-wage law is inaccurate.
        if row[0] == "ARC-079":
            continue
        ident, title, place, period, raw_units, raw_tags, _description, _theory, \
            _evaluation, pdf, pages, _book, _url1, _url2, _wiki, _status, _original = row[:17]
        if pdf not in ARCHIVE_SOURCES:
            raise ValueError(f"Unknown archive PDF for {ident}")
        pages = field(pages)
        if not re.fullmatch(r"[0-9,\s–-]+", pages):
            raise ValueError(f"Invalid PDF pages for {ident}")
        group = units(raw_units)
        tags = [part.strip() for part in field(raw_tags).split(";") if part.strip()]
        topic = tags[0] if tags else field(title)
        cases.append({
            "id": field(ident), "title": field(title), "country": field(place),
            "where": " · ".join(part for part in (field(place), field(period)) if part) or "Archive entry",
            "unit": group[0], "units": group, "topic": topic, "tags": tags,
            "kind": "archiveLead", "source": ARCHIVE_SOURCES[pdf], "page": pages,
            "fact": "The uploaded archive lists this as a possible real-world example. Its event, date and effects have not been checked against public sources.",
            "use": "Use the archive page to investigate the case and connect it to the economic topic.",
            "limit": "No verified public source link is supplied for this entry. Check the original PDF and a reliable public source before citing it.",
        })

    for row in reviewed.iter_rows(min_row=4, values_only=True):
        if not row[0]:
            continue
        ident, title, place, period, raw_units, topic, fact, use, theory, policies, \
            stakeholders, evaluation, hl, connection, book, url1, url2, _wiki, _rank = row[:19]
        group = units(raw_units)
        tags = [field(topic)] + [part.strip() for part in field(theory).split(";") if part.strip()]
        if re.search(r"\bjobs?\b|\bemployment\b", field(fact) + " " + field(evaluation), re.I):
            tags.append("employment")
        cases.append({
            "id": field(ident), "title": field(title), "country": field(place),
            "where": " · ".join((field(place), field(period))),
            "unit": group[0], "units": group, "topic": field(topic),
            "tags": tags,
            "kind": "reviewed", "source": "archiveCatalogueReviewed",
            "fact": field(fact), "use": field(use), "theory": field(theory),
            "policies": field(policies), "stakeholders": field(stakeholders),
            "limit": field(evaluation), "hl": field(hl),
            "archiveConnection": field(connection), "bookLocation": field(book),
            "sourceUrl": url(url1), "contextUrl": url(url2), "contextScope": "Second public case source",
        })

    if len(cases) != 136 or len({case["id"] for case in cases}) != 136:
        raise ValueError(f"Expected 124 archive leads and 12 reviewed cases; found {len(cases)}")
    if any(not case["title"] or not case["topic"] for case in cases):
        raise ValueError("A case is missing its title or topic")
    return cases


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    cases = extract(args.workbook)
    data = json.dumps(cases, ensure_ascii=False, separators=(",", ":"))
    args.output.write_text(
        "// Derived from RWE_Archives_Searchable_Catalogue.xlsx. Archive leads are unverified.\n"
        "KB.sources.push({id:'archiveCatalogueReviewed',title:'RWE Archives Searchable Catalogue — reviewed cases',"
        "note:'Twelve teacher-supplied reviewed cases. Check both linked public sources before citing.'});\n"
        "window.RWE_CASES.push(..." + data + ");\n", encoding="utf-8"
    )
    print(f"Wrote {len(cases)} search entries to {args.output}")


if __name__ == "__main__":
    main()
