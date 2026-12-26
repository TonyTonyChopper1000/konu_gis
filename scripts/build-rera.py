#!/usr/bin/env python3
"""Clean TG RERA's public project map into data/rera.json.

    python scripts/build-rera.py <map.json> <YYYY-MM-DD the file was fetched>

<map.json> is what https://rerait.telangana.gov.in/GIS/default.aspx ("View all projects on Map") loads.
That page has no CAPTCHA. The search form does, and this script does not use it.

What it does
- keeps entries with a registration number; drops drafts, repeats, internal ids and user ids
- drops the "boundaries" text, because it often names private neighbours
- matches village and survey number to the Bhunaksha parcels in public/data, to check the position:
    parcel  the filed survey numbers were found in the filed village; the pin is on those parcels
    filed   no parcel match, but the filed point lies in the filed mandal; the pin is the filed point
    none    neither; the record is listed without a pin
Needs pyarrow.
"""
import collections
import difflib
import json
import math
import re
import statistics
import sys

import pyarrow.parquet as pq

ROOT = 'public/data/'
norm = lambda s: re.sub(r'[^a-z]', '', str(s or '').lower())
ALIAS = {'rcpuram': 'ramachandrapuram', 'patancheru': 'patancheruvu', 'qutballapur': 'quthbullapur', 'narsingi': 'gandipet', 'raidurgpanmaktha': 'raidurgkhalsa'}
DISTRICTS = {'rangareddy': 'rangareddy', 'medchalmalkajgiri': 'medchalmalkajgiri', 'jagithyal': 'jagtial', 'jangaon': 'jangoan', 'warangalrural': 'warangalrural', 'warangalurban': 'warangalurban',
             'hanamkonda': 'warangalurban', 'jayashankar': 'jayashankarbhupalpally', 'kumurambheemasifabad': 'kumurambheemasifabad'}


def tidy(s):
    s = re.sub('^koKapet$', 'Kokapet', str(s or ''))
    s = re.sub(r'\s+', ' ', str(s or '')).strip(' ,.-')
    if not s or norm(s) in ('na', 'nil', 'null', 'none'):
        return None
    if s.isupper() or s.islower():
        s = re.sub(r"[A-Za-z][A-Za-z']*", lambda m: m[0] if len(m[0]) <= 3 and m[0].isupper() and not re.search('[AEIOU]', m[0]) else m[0].capitalize(), s)
    s = re.sub(r"\b(Ii|Iii|Iv|Vi|Vii|Viii)\b", lambda m: m[0].upper(), s)
    return s[0].upper() + s[1:] if not re.search('[A-Z]{2}', s) else s


def close(name, options, cut=0.86):
    n = ALIAS.get(norm(name), norm(name))
    if not n:
        return None
    if n in options:
        return n
    hit = difflib.get_close_matches(n, options, 1, cut)
    return hit[0] if hit else None


def surveys(text):
    """'147/part,148/A' -> ['147', '148']. Ranges such as '206 to 215' are expanded. Plot numbers are ignored."""
    t = re.sub(r'(?i)(plot|flat|h\.?\s?no|house|door|block|ward|old)[^,;&]*', ' ', str(text or ''))
    t = re.sub(r'(\d{1,4})\s*(?:to|-)\s*(\d{1,4})', lambda m: ','.join(map(str, range(int(m[1]), int(m[2]) + 1))) if 0 < int(m[2]) - int(m[1]) <= 40 else m[0], t)
    out = []
    for m in re.finditer(r'(?<![\d/.])(\d{1,4})(?!\d)', t):
        if m[1] not in out:
            out.append(m[1])
    return out[:40]


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110574)


def ring(c, n):
    x = y = 0
    out = []
    for i in range(0, n * 2, 2):
        x, y = x + c[i], y + c[i + 1]
        out.append((x / 1e6, y / 1e6))
    return out


def inside(p, r):
    hit = False
    for (ax, ay), (bx, by) in zip(r, r[-1:] + r[:-1]):
        if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def under_builder_pins(outlines):
    """Which survey parcel each builder project's published position falls on. Unnumbered outlines are ignored."""
    projects, out = json.load(open('data/projects.json')), {}
    for file in ('rangareddy', 'sangareddy'):
        t = pq.read_table(f'{ROOT}parcels/{file}.parquet', columns=['GIS_ID', 'village', 'survey_no', 'coords', 'ring_sizes']).to_pydict()
        for g, v, s, c, n in zip(t['GIS_ID'], t['village'], t['survey_no'], t['coords'], t['ring_sizes']):
            if not re.match(r'\d', s or '') or abs(c[0] / 1e6 - 78.35) > .3 or abs(c[1] / 1e6 - 17.45) > .3:
                continue
            r = None
            for p in projects:
                if abs(c[0] / 1e6 - p['lng']) > .03 or abs(c[1] / 1e6 - p['lat']) > .03:
                    continue
                r = r or ring(c, n[0])
                if inside((p['lng'], p['lat']), r):
                    out[p['id']] = g
                    outlines[g] = [s, v, c[:n[0] * 2]]
    return out


def main():
    raw = json.loads(open(sys.argv[1], encoding='utf-8-sig').read())
    fetched = sys.argv[2]
    index = json.load(open(ROOT + 'index.json'))
    tree = {norm(d['n']): (d, {norm(m['n']): m for m in d['m']}) for d in index['districts']}
    repeated = {p for p, n in collections.Counter((x['lat'], x['lng']) for x in raw).items() if n >= 3}
    outlines = {}
    rows, wanted, seen = [], collections.defaultdict(list), set()
    for x in raw:
        number = str(x.get('Application_No') or '').strip()
        if not re.fullmatch(r'P\d{11}', number) or number in seen:
            continue
        seen.add(number)
        r = {'rera': number, 'name': tidy(x['Name_of_Project']) or number, 'survey': tidy(x['PlotBearing']), 'locality': tidy(x['locality']), 'village': tidy(x['Project_Village']),
             'mandal': tidy(x['Project_Taluka']), 'district': tidy(x['Project_District']), 'pin': str(x['PinCode'] or '').strip() if re.fullmatch(r'5\d{5}', str(x['PinCode'] or '').strip()) else None, 'position': 'none'}
        if r['locality'] and (len(r['locality']) > 60 or re.search(r'(?i)\b(sy|survey|plot)\b', r['locality'])):
            r['locality'] = None                 # survey text typed into the wrong box
        key = norm(x['Project_District'])
        d = tree.get(DISTRICTS.get(key, key))
        mandal = close(x['Project_Taluka'], list(d[1])) if d else None
        point = (x['lng'], x['lat']) if isinstance(x['lng'], (int, float)) and isinstance(x['lat'], (int, float)) else None
        if mandal:
            b = d[1][mandal]['b']
            if point and (x['lat'], x['lng']) not in repeated and b[0] - .01 <= point[0] <= b[2] + .01 and b[1] - .01 <= point[1] <= b[3] + .01:
                r.update(position='filed', at=[round(point[0], 6), round(point[1], 6)])
        if d and surveys(x['PlotBearing']):
            pool = {norm(v['n']): v for m in ([d[1][mandal]] if mandal else d[1].values()) for v in m['v']}
            for name in (x['Project_Village'], x['locality'], re.split(r'(?i)\bvillage\b', str(x['PlotBearing'] or ''))[0].split(' OF ')[-1], x['street']):
                hit = close(re.sub(r'(?i)\b(village|revenue|gram panchayat[h]?)\b', '', str(name or '')), list(pool))
                if hit:
                    wanted[d[0]['f']].append((r, pool[hit], surveys(x['PlotBearing'])))
                    break
        rows.append(r)
    for file, jobs in wanted.items():
        t = pq.read_table(f'{ROOT}parcels/{file}.parquet' if not file.endswith('.parquet') else f'{ROOT}parcels/{file}', columns=['GIS_ID', 'village_id', 'survey_no', 'coords', 'ring_sizes']).to_pydict()
        villages = {v['i'] for _, v, _ in jobs}
        found = collections.defaultdict(list)
        shape = dict(zip(t['GIS_ID'], t['coords']))
        sizes = dict(zip(t['GIS_ID'], t['ring_sizes']))
        for g, v, s, c in zip(t['GIS_ID'], t['village_id'], t['survey_no'], t['coords']):
            m = re.match(r'\d+', s or '')
            if v in villages and m:
                xs, ys, px, py = [], [], 0, 0
                for i in range(0, len(c), 2):
                    px, py = px + c[i], py + c[i + 1]
                    xs.append(px); ys.append(py)
                found[v, m[0]].append((g, s, ((min(xs) + max(xs)) / 2e6, (min(ys) + max(ys)) / 2e6)))
        for r, v, numbers in jobs:
            b = v['b']                            # a few parcels in the state file have broken coordinates, far from their village
            hits = [h for n in numbers for h in found.get((v['i'], n), []) if b[0] - .005 <= h[2][0] <= b[2] + .005 and b[1] - .005 <= h[2][1] <= b[3] + .005]
            if not hits:
                continue
            centre = (statistics.median(h[2][0] for h in hits), statistics.median(h[2][1] for h in hits))
            near = [h for h in hits if metres(h[2], centre) < 1500]
            gap = round(metres(centre, r['at'])) if r['position'] == 'filed' else None
            if not near or (gap or 0) > 1500:      # a different village of the same name, or a wrong filing: trust neither match
                continue
            r.update(position='parcel', parcelVillage=v['n'], parcels=sorted({h[0] for h in near})[:12], matched=sorted({h[1] for h in near}, key=lambda s: int(re.match(r'\d+', s)[0]))[:12], gap=gap, at=[round(centre[0], 6), round(centre[1], 6)])
            for g in r['parcels']:
                outlines[g] = [next(h[1] for h in near if h[0] == g), v['n'], shape[g][:sizes[g][0] * 2]]
    builder = under_builder_pins(outlines)
    rows.sort(key=lambda r: r['rera'])
    json.dump({'source': 'TG RERA public project map', 'url': 'https://rerait.telangana.gov.in/GIS/default.aspx', 'fetched': fetched, 'outlines': outlines, 'builder': builder, 'projects': [{k: v for k, v in r.items() if v is not None} for r in rows]},
              open('data/rera.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(rows), collections.Counter(r['position'] for r in rows), 'gap over 2 km:', sum((r.get('gap') or 0) > 2000 for r in rows), 'of', sum(r.get('gap') is not None for r in rows))


main()
