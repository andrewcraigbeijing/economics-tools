"""Convert the teacher's definitions workbook into browser flashcard data.

Usage: python scripts/build-flashcard-definitions.py INPUT.xlsx [OUTPUT.js]
"""

import json
import sys
from pathlib import Path

from openpyxl import load_workbook


VALID_UNITS = {"Micro", "Macro", "Global"}


def build(source):
    sheet = load_workbook(source, read_only=True, data_only=True)["Definitions"]
    rows = iter(sheet.values)
    expected = ("Term", "Definition", "Source PDF", "PDF page", "Units")
    if tuple(next(rows)[:5]) != expected:
        raise ValueError("Unexpected definitions workbook columns")

    by_term = {}
    for row_number, row in enumerate(rows, start=2):
        term, definition, pdf, page, units = row[:5]
        if not all((term, definition, pdf, page, units)):
            raise ValueError(f"Missing card data on row {row_number}")
        selected_units = [part.strip() for part in str(units).split(",")]
        if not set(selected_units) <= VALID_UNITS:
            raise ValueError(f"Unknown course unit on row {row_number}")

        key = str(term).strip().casefold()
        card = by_term.setdefault(key, {"term": str(term).strip(), "units": [], "definitions": []})
        for unit in selected_units:
            if unit not in card["units"]:
                card["units"].append(unit)
        card["definitions"].append({
            "text": str(definition).strip(),
            "source": str(pdf).strip(),
            "page": str(page).strip(),
        })

    return sorted(by_term.values(), key=lambda card: card["term"].casefold())


def main():
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    output = Path(sys.argv[2] if len(sys.argv) == 3 else "definitions-data.js")
    cards = build(sys.argv[1])
    output.write_text(
        "/* Definitions transcribed from the teacher-provided workbook. */\n"
        "window.ECON_DEFINITIONS = " + json.dumps(cards, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(cards)} cards to {output}")


if __name__ == "__main__":
    main()
