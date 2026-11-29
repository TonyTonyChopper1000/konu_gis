#!/usr/bin/env python3
"""Build the GHMC data set from the two GHMC WKT exports.

    python scripts/build-ghmc.py ghmc_town_survey_wkt.csv ghmc_orr_cadastral_wkt.csv

Writes public/data/ghmc/ (the statewide data in public/data/ is not touched):

    index.json               both layers: district > mandal > area, with counts,
                             extents, file names and row offsets
    ts/<district>.parquet    town survey parcels (TS numbers), one row group per mandal
    orr/<district>.parquet   ORR cadastral parcels (survey numbers), one row group per mandal

Layers
    ts    Town survey. Hierarchy Hyderabad > mandal > ward and block (the source's
          Village column, e.g. "Ward-176 Block-B") > TS number. Extra columns: ward,
          block, govt_land, ulc.
    orr   ORR cadastral. Hierarchy district > mandal > village > survey number, with
          pre-2016 district names as published. Extra columns: type, description.

GIS_ID is unique across both layers and the statewide data:
    GH-TS-<area:05>-<parcel:04>    e.g. GH-TS-00042-0007
    GH-ORR-<area:05>-<parcel:04>   e.g. GH-ORR-00003-0120
Blank district, mandal or area names become 'Not given'. index.json also carries a
tidied ward ("w", e.g. 'Ward 30') and block ("k", e.g. 'Block B') for each town survey
area, used by the Ward and Block filter steps; the Parquet columns keep the names as
published.

where <area> numbers the ward/block or village within the layer (sorted by district,
mandal, name) and <parcel> is the parcel's position within it, in source order.
Statewide ids start with TG-, so no id can repeat.

Outlines are encoded like the statewide files (see scripts/build-parquet.py): degrees
times 1,000,000 rounded to whole numbers, first point of a ring absolute, then
differences; repeated and closing points dropped; rings under 3 points left out.

Needs pyarrow.
"""
import csv
import json
import math
import os
import re
import sys
from collections import Counter

import pyarrow as pa
import pyarrow.parquet as pq

SCALE = 1_000_000
OUT = 'public/data/ghmc'
# App-side area ids, kept clear of the statewide village ids (0 to about 11,000).
ID_BASE = {'ts': 20_000, 'orr': 40_000}
NO_DISTRICT = 'Not given'
NOT_GIVEN = 'Not given'


def ward_label(raw):
    """Tidy ward name for the filter menus ('WARD-30', 'Ward-30', 'WADR-30' -> 'Ward 30')."""
    match = re.match(r'(?i)^\s*w[a-z]*\W*(\d+)([a-z]?)\s*$', raw)
    if match:
        return f'Ward {int(match.group(1))}{match.group(2).upper()}'
    return raw.strip().title() or 'Ward not given'


def block_label(raw):
    """Tidy block name for the filter menus ('BLOCK-B', 'Block B', 'BLOCCK-B' -> 'Block B')."""
    match = re.match(r'(?i)^\s*b\w*\W*([a-z])\s*$', raw)
    return f'Block {match.group(1).upper()}' if match else (raw.strip() or 'No block')

LAYERS = {
    'ts': {
        'label': 'Town survey',
        'number_label': 'TS number',
        'number_column': 'TS_No',
        'area_label': 'Ward / block',
        'prefix': 'GH-TS',
        'extra': [('ward', 'Ward'), ('block', 'Block'), ('govt_land', 'Govt_Land'), ('ulc', 'ULC')],
    },
    'orr': {
        'label': 'ORR cadastral',
        'number_label': 'Survey number',
        'number_column': 'survey_no',
        'area_label': 'Village',
        'prefix': 'GH-ORR',
        'extra': [('type', 'Type'), ('description', 'Description')],
    },
}


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-') or 'not-given'


def encode(wkt, box):
    """MULTIPOLYGON WKT -> (coords, ring_sizes, polygon_sizes), or None if nothing usable."""
    body = wkt.strip()
    if not body.startswith('MULTIPOLYGON'):
        return None
    body = body[body.index('(((') + 3: body.rindex(')))')]
    coords, rings, polys = [], [], []
    for polygon in body.split(')),(('):
        ring_count = 0
        for ring in polygon.split('),('):
            flat, count, first, prev = [], 0, None, None
            for point in ring.split(','):
                lon, lat = point.split()
                x = math.floor(float(lon) * SCALE + 0.5)
                y = math.floor(float(lat) * SCALE + 0.5)
                if prev == (x, y):
                    continue
                if prev is None:
                    flat += [x, y]
                    first = (x, y)
                else:
                    flat += [x - prev[0], y - prev[1]]
                prev = (x, y)
                count += 1
                box[0] = min(box[0], x); box[1] = min(box[1], y)
                box[2] = max(box[2], x); box[3] = max(box[3], y)
            if count > 1 and prev == first:
                del flat[-2:]
                count -= 1
            if count >= 3:
                coords += flat
                rings.append(count)
                ring_count += 1
            elif ring_count == 0:
                break    # outer ring too small: drop the polygon
        if ring_count:
            polys.append(ring_count)
    return (coords, rings, polys) if polys else None


def grow(box, other):
    box[0] = min(box[0], other[0]); box[1] = min(box[1], other[1])
    box[2] = max(box[2], other[2]); box[3] = max(box[3], other[3])


def degrees(box):
    return [round(v / SCALE, 5) for v in box]


def build_layer(key, csv_path):
    layer = LAYERS[key]
    csv.field_size_limit(sys.maxsize)
    areas = {}    # (district, mandal, area) -> {'rows': [...], 'box': [...]}
    read = dropped = 0
    with open(csv_path, newline='', encoding='utf-8') as handle:
        for row in csv.DictReader(handle):
            read += 1
            district = row['District'].strip() or NO_DISTRICT
            place = (district, row['Mandal'].strip() or NOT_GIVEN, row['Village'].strip() or NOT_GIVEN)
            area = areas.setdefault(place, {'rows': [], 'box': [math.inf, math.inf, -math.inf, -math.inf],
                                            'ward': row.get('Ward', ''), 'block': row.get('Block', '')})
            shape = encode(row['WKT'], area['box'])
            if shape is None:
                dropped += 1
                continue
            area['rows'].append((row, shape))

    order = sorted((p for p in areas if areas[p]['rows']), key=lambda p: tuple(s.lower() for s in p))
    if len(order) > 99_999 or max(len(areas[p]['rows']) for p in order) > 9_999:
        sys.exit(f'{key}: too large for the GIS_ID format')

    schema = pa.schema(
        [('GIS_ID', pa.string()), ('district', pa.string()), ('mandal', pa.string()), ('area', pa.string()),
         ('area_id', pa.int32()), ('parcel', pa.int32()), (layer['number_column'], pa.string())]
        + [(name, pa.string()) for name, _ in layer['extra']]
        + [('coords', pa.list_(pa.int32())), ('ring_sizes', pa.list_(pa.int32())), ('polygon_sizes', pa.list_(pa.int32()))]
    )
    delta = {name: 'DELTA_BINARY_PACKED' for name in ('area_id', 'parcel', 'coords', 'ring_sizes', 'polygon_sizes')}
    delta['GIS_ID'] = 'DELTA_BYTE_ARRAY'
    dictionary = ['district', 'mandal', 'area', layer['number_column']] + [name for name, _ in layer['extra']]

    out_dir = os.path.join(OUT, key)
    os.makedirs(out_dir, exist_ok=True)
    districts, ids, total = [], set(), 0
    by_district = {}
    for number, place in enumerate(order):
        by_district.setdefault(place[0], []).append((number, place))

    for district_name, places in by_district.items():
        file_name = f'{slug(district_name)}.parquet'
        path = os.path.join(out_dir, file_name)
        writer = pq.ParquetWriter(path, schema, compression='zstd', compression_level=19,
                                  use_dictionary=dictionary, column_encoding=delta)
        district = {'n': district_name, 'c': 0, 'b': [math.inf, math.inf, -math.inf, -math.inf], 'f': file_name, 'm': []}
        row_at = 0
        mandals = {}
        for number, place in places:
            mandals.setdefault(place[1], []).append((number, place))
        for mandal_name, mandal_places in mandals.items():
            mandal = {'n': mandal_name, 'c': 0, 'b': [math.inf, math.inf, -math.inf, -math.inf], 'v': []}
            cols = {field.name: [] for field in schema}
            for number, place in mandal_places:
                area = areas[place]
                entry = {'i': ID_BASE[key] + number, 'n': place[2], 'c': len(area['rows']),
                         'b': degrees(area['box']), 'o': row_at}
                if key == 'ts':    # tidy ward and block, for the Ward and Block filter steps
                    entry['w'] = ward_label(area['ward'])
                    entry['k'] = block_label(area['block'])
                mandal['v'].append(entry)
                for position, (row, (coords, rings, polys)) in enumerate(area['rows']):
                    gis_id = f"{layer['prefix']}-{number:05d}-{position:04d}"
                    ids.add(gis_id)
                    cols['GIS_ID'].append(gis_id)
                    cols['district'].append(place[0])
                    cols['mandal'].append(place[1])
                    cols['area'].append(place[2])
                    cols['area_id'].append(number)
                    cols['parcel'].append(position)
                    cols[layer['number_column']].append(row['Survey_No'].strip())
                    for name, source in layer['extra']:
                        cols[name].append(row[source].strip())
                    cols['coords'].append(coords)
                    cols['ring_sizes'].append(rings)
                    cols['polygon_sizes'].append(polys)
                    row_at += 1
                mandal['c'] += len(area['rows'])
                grow(mandal['b'], area['box'])
            writer.write_table(pa.table(cols, schema=schema), row_group_size=len(cols['GIS_ID']) + 1)
            district['c'] += mandal['c']
            grow(district['b'], mandal['b'])
            mandal['b'] = degrees(mandal['b'])
            district['m'].append(mandal)
        writer.close()
        district['b'] = degrees(district['b'])
        district['z'] = os.path.getsize(path)
        total += district['c']
        districts.append(district)
        print(f"  {key}/{file_name:28} {district['c']:>8,} parcels {district['z'] / 1e6:6.1f} MB")

    if len(ids) != total:
        sys.exit(f'{key}: GIS_ID not unique ({len(ids):,} ids for {total:,} parcels)')
    numbered = sum(1 for p in order for row, _ in areas[p]['rows'] if row['Survey_No'].strip())
    print(f'{key}: read {read:,} rows, wrote {total:,} parcels in {len(order):,} areas, '
          f'{dropped} without a usable outline, {total - numbered:,} without a number')
    return {
        'id': key, 'label': layer['label'], 'numberLabel': layer['number_label'],
        'numberColumn': layer['number_column'], 'areaLabel': layer['area_label'],
        'parcels': total, 'areas': len(order), 'noOutline': dropped, 'districts': districts,
    }, ids


def main(ts_csv, orr_csv):
    layers, all_ids = [], set()
    for key, path in (('ts', ts_csv), ('orr', orr_csv)):
        layer, ids = build_layer(key, path)
        if all_ids & ids:
            sys.exit('GIS_ID repeats across layers')
        all_ids |= ids
        layers.append(layer)
    index = {'name': 'GHMC', 'source': 'GHMC town survey and ORR cadastral WKT exports', 'layers': layers}
    with open(os.path.join(OUT, 'index.json'), 'w') as handle:
        json.dump(index, handle, separators=(',', ':'))
    print(f'{len(all_ids):,} unique GIS_IDs across both layers')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
