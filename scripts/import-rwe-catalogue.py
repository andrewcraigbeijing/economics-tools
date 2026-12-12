"""Build the public RWE catalogue from the teacher-supplied spreadsheet.

Usage: python scripts/import-rwe-catalogue.py INPUT.xlsx rwe-catalogue-data.js
The original workbook is deliberately kept outside the public website.
"""

import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

from openpyxl import load_workbook


def text(value):
    return str(value).strip() if value is not None else ""


def public_url(value):
    url = text(value)
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError(f"Invalid public source URL: {url[:100]}")
    return url


def extract(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    sheet = workbook["RWE catalogue"]
    expected = ["ID", "Case", "Country", "Year", "Units", "Topic", "Case description",
                "Why it fits", "Theory and connections", "Possible policies", "Observed value",
                "Evaluation angle", "HL extension", "Textbook example location", "Source 1",
                "Source 2", "Source 2 scope", "Indicator code"]
    header = next(sheet.iter_rows(min_row=9, max_row=9, values_only=True))[1:19]
    if list(header) != expected:
        raise ValueError("The catalogue columns have changed; review the import mapping.")

    cases = []
    for row in sheet.iter_rows(min_row=10, values_only=True):
        if not row[1]:
            continue
        ident, title, country, year, units, topic, fact, use, theory, policies, value, \
            evaluation, hl, book, _label1, _label2, scope, indicator, url1, url2 = row[1:21]
        units = [int(part.strip()) for part in text(units).split(",")]
        if any(unit not in (1, 2, 3, 4) for unit in units):
            raise ValueError(f"Invalid unit for {ident}")
        kind = "indicator" if indicator else "event"
        case = {
            "id": text(ident), "title": text(title), "country": text(country), "year": int(year),
            "where": f"{text(country)} · {year}", "unit": units[0], "units": units,
            "topic": text(topic), "kind": kind,
            "tags": [text(topic)] + [text(part) for part in text(theory).split(";") if text(part)],
            "fact": text(fact), "use": text(use), "theory": text(theory),
            "policies": text(policies), "limit": text(evaluation), "hl": text(hl),
            "bookLocation": text(book), "source": "catalogue1000",
            "sourceUrl": public_url(url1), "contextUrl": public_url(url2),
            "contextScope": text(scope),
        }
        if not all(case[field] for field in ("id", "title", "country", "topic", "fact", "use", "limit")):
            raise ValueError(f"Required field missing for {ident}")
        cases.append(case)
    if len(cases) != 1000 or len({case["id"] for case in cases}) != 1000:
        raise ValueError(f"Expected 1000 distinct examples; found {len(cases)}")
    return cases


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    cases = extract(args.workbook)
    data = json.dumps(cases, ensure_ascii=False, separators=(",", ":"))
    args.output.write_text(
        "// Derived from the teacher-supplied IB_Economics_1000_RWEs.xlsx. "
        "Statistics and links require checking at the source.\n"
        "KB.sources.push({id:'catalogue1000',title:'IB Economics 1000 RWEs catalogue',"
        "note:'Teacher-supplied country/year observations and three historical cases. "
        "Check values and dates at the linked sources; suggested policies are not reported actions.'});\n"
        "window.RWE_CASES.push(..." + data + ");\n", encoding="utf-8")
    print(f"Wrote {len(cases)} examples to {args.output}")


if __name__ == "__main__":
    main()
