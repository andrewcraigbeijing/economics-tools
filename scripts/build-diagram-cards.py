"""Crop selected diagrams from the teacher-provided Cambridge PDF for recall cards."""
from pathlib import Path
import re
import fitz
from PIL import Image

SOURCE = Path('/workspace/attachments/73621918-1bac-4cfd-837a-51746be6ddda/3 IB Economics - Diagrams.pdf')
OUTPUT = Path(__file__).resolve().parents[1] / 'assets' / 'diagram-cards'
FIGURES = {
    '1.1': ('Production possibilities curve', 'Micro'),
    '2.11': ('Market equilibrium', 'Micro'),
    '2.12': ('Increase in demand', 'Micro'),
    '2.13': ('Change in supply', 'Micro'),
    '3.1': ('Price elasticity of demand', 'Micro'),
    '4.1': ('Price ceiling', 'Micro'),
    '4.5': ('Price floor', 'Micro'),
    '4.11': ('Indirect tax', 'Micro'),
    '4.15': ('Subsidy', 'Micro'),
    '5.3': ('Negative production externality', 'Micro'),
    '5.9': ('Negative consumption externality', 'Micro'),
    '6.1': ('Positive production externality', 'Micro'),
    '6.4': ('Positive consumption externality', 'Micro'),
    '8.3': ('Business cycle', 'Macro'),
    '9.1': ('Aggregate demand', 'Macro'),
    '9.3': ('Short-run macroeconomic equilibrium', 'Macro'),
    '10.5': ('Demand-pull inflation', 'Macro'),
    '10.6': ('Cost-push inflation', 'Macro'),
    '12.4': ('Lorenz curve', 'Macro'),
    '13.2': ('Expansionary demand-side policy', 'Macro'),
    '14.6': ('Tariff', 'Global'),
    '14.8': ('Quota', 'Global'),
    '16.1a': ('Floating exchange rate', 'Global'),
    '17.3': ('J-curve effect', 'Global'),
    '19.1': ('Poverty cycle', 'Global'),
}

def build():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(SOURCE)
    found = {}
    for page_number, page in enumerate(doc, 1):
        blocks = sorted(page.get_text('blocks'), key=lambda block: block[1])
        figures = []
        for block in blocks:
            match = re.match(r'Figure\s+(\d+\.\d+[a-z]?)\s*:', block[4].strip())
            if match:
                figures.append((match.group(1), block[1], block[3]))
        for figure_index, (figure_id, caption_top, _) in enumerate(figures):
            if figure_id not in FIGURES:
                continue
            if figure_index:
                previous_bottom = figures[figure_index - 1][2]
                intervening = [b for b in blocks if previous_bottom < b[1] < caption_top and b[4].strip() and not b[4].strip().startswith('Figure')]
                tip = next((b for b in intervening if b[4].strip() == 'TIP'), None)
                explanation = next((b for b in intervening if tip and b[1] > tip[1] and b[1] < tip[1] + 95), None)
                top = (explanation[3] if explanation else previous_bottom + 50) + 15
                headings = [b for b in intervening if 'Chapter ' in b[4] or 'Unit ' in b[4]]
                if headings:
                    top = max(top, headings[-1][3] + 12)
            else:
                top = max(70, caption_top - 260)
                headings = [b for b in blocks if b[3] < caption_top and ('Chapter ' in b[4] or 'Unit ' in b[4])]
                if headings:
                    top = max(top, headings[-1][3] + 8)
            top = min(top, caption_top - 70)
            clip = fitz.Rect(55, top, 540, caption_top - 5)
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), clip=clip, alpha=False)
            image = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            image.save(OUTPUT / f'{figure_id}.webp', 'WEBP', quality=85, method=6)
            found[figure_id] = (page_number, image.size)
    missing = set(FIGURES) - set(found)
    if missing:
        raise RuntimeError(f'Missing figures: {sorted(missing)}')
    for figure_id, (page_number, size) in found.items():
        print(f'{figure_id}\tPDF page {page_number}\t{size[0]}x{size[1]}')

if __name__ == '__main__':
    build()
