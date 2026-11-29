#!/usr/bin/env python3
"""Turn a district Parquet file into ordinary GeoJSON (longitude/latitude in degrees).

    python scripts/parquet_to_geojson.py public/data/parcels/adilabad.parquet adilabad.geojson
    python scripts/parquet_to_geojson.py public/data/parcels/adilabad.parquet out.geojson --village Shamshabad

Works for the statewide files and the GHMC ones (public/data/ghmc/ts, public/data/ghmc/orr).
The result opens in QGIS, geopandas, kepler.gl, Mapshaper and so on. Needs pyarrow.
Column layout is described at the top of scripts/build-parquet.py.
"""
import argparse
import json

import pyarrow.parquet as pq

SCALE = 1_000_000


def rings_of(coords, ring_sizes):
    at = 0
    for size in ring_sizes:
        x = y = 0
        ring = []
        for k in range(size):
            x += coords[at + 2 * k]
            y += coords[at + 2 * k + 1]
            ring.append([x / SCALE, y / SCALE])
        ring.append(ring[0])    # close the ring
        at += 2 * size
        yield ring


def to_feature(row):
    rings = rings_of(row['coords'], row['ring_sizes'])
    polygons = [[next(rings) for _ in range(count)] for count in row['polygon_sizes']]
    geometry = (
        {'type': 'Polygon', 'coordinates': polygons[0]} if len(polygons) == 1
        else {'type': 'MultiPolygon', 'coordinates': polygons}
    )
    shape = ('coords', 'ring_sizes', 'polygon_sizes')
    properties = {key: value for key, value in row.items() if key not in shape}
    return {'type': 'Feature', 'properties': properties, 'geometry': geometry}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('parquet')
    parser.add_argument('geojson')
    parser.add_argument('--mandal', help='keep only this mandal (name as in the file)')
    parser.add_argument('--village', help='keep only this village, or ward/block area for GHMC (name as in the file)')
    args = parser.parse_args()

    filters = []
    if args.mandal:
        filters.append(('mandal', '=', args.mandal))
    if args.village:
        column = 'area' if 'area' in pq.read_schema(args.parquet).names else 'village'
        filters.append((column, '=', args.village))
    table = pq.read_table(args.parquet, filters=filters or None)

    with open(args.geojson, 'w') as out:
        out.write('{"type":"FeatureCollection","features":[\n')
        for n, row in enumerate(table.to_pylist()):
            out.write((',\n' if n else '') + json.dumps(to_feature(row), separators=(',', ':')))
        out.write('\n]}\n')
    print(f'{table.num_rows:,} parcels written to {args.geojson}')


if __name__ == '__main__':
    main()
