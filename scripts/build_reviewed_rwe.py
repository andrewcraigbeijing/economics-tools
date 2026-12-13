"""Build the public RWE case index from the reviewed workbook.

Only the two reviewed case sheets are read. The sheet of verbatim archive text
is deliberately excluded. The workbook itself stays outside the public site.
"""

import argparse
import ipaddress
import json
import re
from pathlib import Path
from urllib.parse import urlparse

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
SHEETS = ('Reviewed archive', 'Additional 12')
ARCHIVES = {
    'RWE Archive - Micro .pdf': 'archiveMicro',
    'RWE Archive - Macro.pdf': 'archiveMacro',
    'RWE Archive - Global.pdf': 'archiveGlobal',
}
COUNTRIES = (
    'United States', 'United Kingdom', 'South Korea', 'New Zealand', 'South Africa',
    'Saudi Arabia', 'Argentina', 'Australia', 'Bangladesh', 'Belgium', 'Brazil',
    'Canada', 'China', 'Ethiopia', 'Finland', 'France', 'Germany', 'Greece',
    'Iceland', 'India', 'Indonesia', 'Italy', 'Japan', 'Kenya', 'Malaysia',
    'Mexico', 'Nepal', 'Norway', 'Peru', 'Portugal', 'Rwanda', 'Singapore',
    'Spain', 'Sri Lanka', 'Sweden', 'Tanzania', 'Venezuela', 'Zimbabwe',
)


def clean(value):
    text = re.sub(r'\s+', ' ', str(value or '')).strip()
    return text.replace('Integra=on', 'Integration').replace('integra=on', 'integration').replace('Poli=cal', 'Political').replace('poli=cal', 'political')


def public_url(value):
    url = clean(value)
    parsed = urlparse(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password:
        return ''
    host = parsed.hostname.lower()
    if '.' not in host or host.endswith(('.local', '.internal', '.localhost')):
        return ''
    try:
        ipaddress.ip_address(host)
        return ''
    except ValueError:
        return url


def countries_for(place, title):
    text = (place + ' ' + title).lower()
    matches = [name for name in COUNTRIES if re.search(r'(?<![a-z])' + re.escape(name.lower()) + r'(?![a-z])', text)]
    if 'usa' in text or re.search(r'\bu\.s\.', text):
        matches.append('United States')
    if place.lower() == 'london':
        matches.append('United Kingdom')
    if place.lower() == 'beijing':
        matches.append('China')
    matches = list(dict.fromkeys(matches))
    return matches


def years_for(period, title):
    text = period + ' ' + title
    years = re.findall(r'\b(?:19|20)\d{2}\b', text)
    for start, end in re.findall(r'\b((?:19|20)\d{2})\s*[–-]\s*(\d{2})(?!\d)', text):
        years.append(start[:2] + end)
    return list(dict.fromkeys(years))


def make_case(row):
    case_id = clean(row['ID'])
    if not re.fullmatch(r'(?:ARC|REV)-\d{3}', case_id):
        raise ValueError(f'Unexpected case ID: {case_id!r}')
    title = clean(row['Case'])
    if case_id == 'ARC-072':
        title = title.removesuffix(':')
    if case_id == 'ARC-095':
        title = 'NAFTA and the United States–Mexico–Canada Agreement (USMCA)'
    place = clean(row['Place'])
    period = clean(row['Period'])
    unit_values = [int(value) for value in re.findall(r'[1-4]', clean(row['IB units']))]
    if not title or not unit_values:
        raise ValueError(f'Missing title or unit: {case_id}')
    archive_file = clean(row['Archive file'])
    source = ARCHIVES.get(archive_file, 'reviewedWorkbook')
    links = []
    for position in (1, 2):
        url = public_url(row[f'Source {position} URL'])
        if url:
            links.append({'title': f'Research link {position} · {urlparse(url).hostname.removeprefix("www.")}', 'url': url})
    topic_text = clean(row['Search topics'])
    if case_id == 'ARC-095':
        topic_text += '; USMCA; Canada; Mexico; United States'
    topic = topic_text.split(';')[0].strip()
    policy = clean(row['Relevant policies'])
    rank = int(row['Website rank'])
    if rank not in (1, 2, 3):
        raise ValueError(f'Unexpected website rank: {case_id}')
    years = years_for(period, title)
    countries = countries_for(place, title)
    return {
        'id': 'reviewed-' + case_id.lower(),
        'title': title,
        'where': ' · '.join(part for part in (place, period) if part) or title,
        'country': countries[0] if len(countries) == 1 else '',
        'countries': countries,
        'year': years[0] if years else '',
        'years': years,
        'unit': unit_values[0],
        'units': list(dict.fromkeys(unit_values)),
        'topic': topic,
        'tags': [value for value in (topic, policy) if value],
        'search': topic_text + ' ' + policy,
        'fact': ('NAFTA entered into force in 1994 and was replaced by the USMCA in 2020 between Canada, Mexico and the United States.'
                 if case_id == 'ARC-095' else clean(row['Situation / event / policy'])),
        'use': clean(row['Why it fits']),
        'limit': clean(row['Evaluation angle']),
        'hl': clean(row['HL extension']),
        'caution': clean(row['Archive correction / caution']) if case_id.startswith('ARC-') else '',
        'scopeCheck': 'final publication check' in clean(row['Editorial status']).lower(),
        'rank': rank,
        'source': source,
        'page': clean(row['PDF page(s)']) if source != 'reviewedWorkbook' else '',
        'links': links,
        'reviewed': True,
    }


def build(workbook_path, output_path):
    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    cases = []
    for sheet_name in SHEETS:
        rows = iter(workbook[sheet_name].values)
        next(rows)
        next(rows)
        headers = next(rows)
        for values in rows:
            row = dict(zip(headers, values))
            if row.get('ID'):
                cases.append(make_case(row))
    if len(cases) != 137 or len({case['id'] for case in cases}) != 137:
        raise ValueError(f'Expected 137 distinct reviewed cases, found {len(cases)}')
    if sum(case['scopeCheck'] for case in cases) != 25:
        raise ValueError('Expected 25 source-scope cautions')
    data = json.dumps(cases, ensure_ascii=False, indent=2)
    header = ('// Generated from the two reviewed case sheets; the original-extract sheet and '
              'workbook are not published.\n'
              'KB.sources.push({id:"reviewedWorkbook",title:"RWE Archives Reviewed Cases",'
              'note:"Reviewed case summaries and external research links; verify original sources before assessed use."});\n')
    output_path.write_text(header + 'window.RWE_CASES.push(...' + data + ');\n', encoding='utf-8')
    print(f'Wrote {len(cases)} reviewed cases to {output_path}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workbook', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT / 'reviewed-rwe-data.js')
    args = parser.parse_args()
    build(args.workbook, args.output)
