#!/usr/bin/env python3
"""Pack the per-village JSON files into one Parquet file per district.

    python scripts/build-parquet.py public/data

Reads   public/data/index.json and public/data/v/<group>/<village>.json
          (the output of scripts/build-data.pl)
Writes  public/data/parcels/<district>.parquet, one row group per mandal
        public/data/index.json, adding to each district its file name ("f") and size
          in bytes ("z"), and to each village the row its parcels start at ("o")

Needs pyarrow (pip install pyarrow).

Columns, one row per parcel, sorted by mandal, village, then parcel:

    district, mandal, village   names (dictionary encoded, so almost free)
    village_id                  the village's id in index.json
    parcel                      position of the parcel within its village
    survey_no                   survey number as in the source ('' when none)
    coords                      outline points as integers: longitude and latitude
                                times 1,000,000; the first point of each ring is
                                absolute, every later one the difference from the
                                point before it. Rings are not closed.
    ring_sizes                  points in each ring, in order
    polygon_sizes               rings in each polygon (outer ring first, then holes)

scripts/parquet_to_geojson.py turns a file back into ordinary GeoJSON.
"""
import json
import os
import re
import sys

import pyarrow as pa
import pyarrow.parquet as pq

SCHEMA = pa.schema([
    ('district', pa.string()),
    ('mandal', pa.string()),
    ('village', pa.string()),
    ('village_id', pa.int32()),
    ('parcel', pa.int32()),
    ('survey_no', pa.string()),
    ('coords', pa.list_(pa.int32())),
    ('ring_sizes', pa.list_(pa.int32())),
    ('polygon_sizes', pa.list_(pa.int32())),
])
DELTA = {name: 'DELTA_BINARY_PACKED' for name in ('village_id', 'parcel', 'coords', 'ring_sizes', 'polygon_sizes')}


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def main(root):
    index_path = os.path.join(root, 'index.json')
    index = json.load(open(index_path))
    group = index['group']
    out_dir = os.path.join(root, 'parcels')
    os.makedirs(out_dir, exist_ok=True)
    used = set()
    total = 0

    for district in index['districts']:
        name = slug(district['n'])
        while name in used:
            name += '-x'
        used.add(name)
        district['f'] = f'{name}.parquet'
        path = os.path.join(out_dir, district['f'])
        writer = pq.ParquetWriter(
            path, SCHEMA, compression='zstd', compression_level=19,
            use_dictionary=['district', 'mandal', 'village', 'survey_no'],
            column_encoding=DELTA, write_statistics=['village_id'],
        )
        row = 0
        for mandal in district['m']:
            cols = {field.name: [] for field in SCHEMA}
            for village in mandal['v']:
                vid = village['i']
                raw = json.load(open(os.path.join(root, 'v', str(vid // group), f'{vid}.json')))
                village['o'] = row
                if len(raw['p']) != village['c']:
                    sys.exit(f"village {vid}: index says {village['c']} parcels, file has {len(raw['p'])}")
                for position, (survey, polygons) in enumerate(raw['p']):
                    coords, rings, polys = [], [], []
                    for polygon in polygons:
                        polys.append(len(polygon))
                        for ring in polygon:
                            rings.append(len(ring) // 2)
                            coords.extend(ring)
                    cols['district'].append(district['n'])
                    cols['mandal'].append(mandal['n'])
                    cols['village'].append(village['n'])
                    cols['village_id'].append(vid)
                    cols['parcel'].append(position)
                    cols['survey_no'].append(survey)
                    cols['coords'].append(coords)
                    cols['ring_sizes'].append(rings)
                    cols['polygon_sizes'].append(polys)
                    row += 1
            # One row group per mandal: a village is read with its mandal's row group.
            writer.write_table(pa.table(cols, schema=SCHEMA), row_group_size=max(row, 1) + 1)
        writer.close()
        district['z'] = os.path.getsize(path)    # lets the app skip a HEAD request
        total += row
        print(f"{district['f']:32} {row:>9,} parcels {os.path.getsize(path) / 1e6:7.1f} MB")

    with open(index_path, 'w') as handle:
        json.dump(index, handle, separators=(',', ':'))
    print(f'{total:,} parcels in {len(index["districts"])} files')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'public/data')
