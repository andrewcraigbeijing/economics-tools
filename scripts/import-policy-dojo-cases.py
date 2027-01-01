"""Convert the teacher's thirty fictional Paper 3 cases into Policy Dojo data."""

import json
import re
import sys
from pathlib import Path

from docx import Document


QUESTION_PREFIX = "Using the information provided and your knowledge of economics, recommend a policy to "
FIGURE_NOTES = [
    "Households returning containers in 2026: Lakeside pilot 68%, Market pilot 57%, Eastbank 18%, Hill 15%.",
    "Medical-equipment import shares in 2023: Serin 72%, Lomar 18%, Vastra 10%; in 2026: Serin 82%, Lomar 11%, Vastra 7%.",
    "Live coral cover at monitored sites fell from 65% in 2022 to 62% in 2023, 57% in 2024, 51% in 2025 and 47% in 2026.",
    "Dissolved metals: 0.006 mg/L upstream, 0.028 mg/L two kilometres below the mine, and 0.017 mg/L ten kilometres below it. Local reference level: 0.010 mg/L.",
    "Childcare has a positive external benefit: MSB exceeds MPB, while supply is MPC = MSC. The market quantity Qm is below the socially optimal quantity Q*.",
    "Respiratory clinic visits per 1,000 residents: within 2 km of the port, 30 in 2023 and 46 in 2026; 5–10 km away, 17 in 2023 and 19 in 2026.",
    "Pesticide-intensive vegetable output has an external cost: MSC exceeds MPC, while demand is MPB = MSB. Market quantity Qm exceeds socially optimal Q*.",
    "Share of edible food waste in a municipal survey: supermarkets 45%, restaurants 35%, households 20%.",
]


def independent_passage(text: str) -> str:
    """Leave table and figure observations for students to make themselves."""
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", text)
    sentences = [sentence for sentence in sentences if not re.search(r"\b(?:Table|Figure)\s+\d+\b", sentence)]
    passage = " ".join(sentences)
    passage = passage.replace(
        "Marine scientists say warmer water has also affected the reef, so the figure alone does not show how much damage was caused by tourists.",
        "Marine scientists say warmer water has also affected the reef, making the causes of the damage difficult to isolate.",
    ).replace(
        "Other factors may also affect the difference.",
        "Other factors may also affect local health outcomes.",
    ).replace(
        "Local firms also report delays in securing visas for business visitors and conference groups.",
        "Hotels have reduced hiring. Local firms also report delays in securing visas for business visitors and conference groups.",
    ).replace(
        "Workers in industrial towns are often reluctant to move because housing elsewhere is expensive.",
        "Workers in industrial towns are often reluctant to move because housing elsewhere is expensive. A retraining pilot reaches only a small number of people who have lost jobs.",
    )
    return passage.strip()


def main(source: Path, destination: Path, image_dir: Path) -> None:
    document = Document(source)
    headings = [i for i, paragraph in enumerate(document.paragraphs) if paragraph.style.name == "Heading 1"]
    if len(headings) != 30 or len(document.tables) != 60:
        raise ValueError("Expected thirty cases and sixty tables")
    cases = []
    image_number = 0
    image_dir.mkdir(parents=True, exist_ok=True)
    for index, start in enumerate(headings):
        end = headings[index + 1] if index + 1 < len(headings) else len(document.paragraphs)
        paragraphs = document.paragraphs[start:end]
        title = re.sub(r"^\d+\.\s*", "", paragraphs[0].text.strip())
        coverage = paragraphs[1].text.lower()
        units = [unit for unit, keyword in (("Micro", "microeconomics"), ("Macro", "macroeconomics"), ("Global", "global economics")) if keyword in coverage]
        case_text = [independent_passage(p.text.strip()) for p in paragraphs if p.style.name == "Normal" and p.text.strip() and not re.match(r"^(?:Table|Figure) \d+:|^Policy recommendation question", p.text)]
        if len(case_text) != 4 or not units:
            raise ValueError(f"Unexpected paragraphs or units for {title}")
        raw_question = next(p.text.split("\n", 1)[1].strip() for p in paragraphs if p.text.startswith("Policy recommendation question"))
        goal_match = re.search(r"(?:that|which) could be (?:introduced|used)\b.*?\bto ([^.]+)\. \[10\]$", raw_question)
        restriction_match = re.search(r"recommend a policy other than (.+?) that could", raw_question)
        if not goal_match:
            raise ValueError(f"Question format changed for {title}: {raw_question}")
        goal = goal_match.group(1)
        restriction = restriction_match.group(1) if restriction_match else ""
        question = QUESTION_PREFIX + goal + (f" (other than {restriction})" if restriction else "") + "."
        tables = []
        evidence = []
        captions = [p.text.strip() for p in paragraphs if re.match(r"^Table \d+:", p.text)]
        for table_number, table in enumerate(document.tables[index * 2:index * 2 + 2]):
            grid = [[cell.text.strip().replace("\n", " ") for cell in row.cells] for row in table.rows]
            if len(grid) < 3 or len(grid[0]) < 2:
                raise ValueError(f"Incomplete table in {title}")
            tables.append({"title": captions[table_number], "columns": grid[0], "rows": grid[1:]})
            for row in grid[1:4]:
                evidence.append(f"{row[0]}: " + "; ".join(f"{heading} {value}" for heading, value in zip(grid[0][1:], row[1:])))
        item = {"title": title, "unit": units[0], "units": units, "kind": "teacher-case", "source": "Teacher-provided Thirty Paper 3 policy case studies · fictional", "paragraphs": case_text, "tables": tables, "evidence": evidence, "question": question}
        images = [p for p in paragraphs if p._element.xpath(".//a:blip")]
        if images:
            if len(images) != 1:
                raise ValueError(f"Unexpected number of figures in {title}")
            image_number += 1
            blip = images[0]._element.xpath(".//a:blip")[0]
            relation = blip.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed")
            image_path = image_dir / f"case-{image_number:02d}.png"
            image_path.write_bytes(document.part.related_parts[relation].blob)
            caption = next(p.text.strip() for p in paragraphs if p.text.startswith("Figure "))
            item["figure"] = {"title": caption, "src": f"assets/policy-dojo/{image_path.name}", "description": FIGURE_NOTES[image_number - 1]}
        cases.append(item)
    if image_number != 8:
        raise ValueError("Expected eight figures")
    destination.write_text("/* Adapted directly from the teacher-provided fictional Paper 3 cases. */\nwindow.ECON_POLICY_CASES = " + json.dumps(cases, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print(f"Wrote {len(cases)} cases and {image_number} figures to {destination}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
