# Telangana survey parcel map

A full-screen map for finding and viewing survey parcels anywhere in Telangana.
Vite + React, with MapLibre GL for the map.

- **Search any village** by name, or choose **District → Mandal → Village → Survey
  number**. The parcels of the chosen mandal or village are drawn and tinted; a chosen
  survey number is zoomed to and highlighted.
- **Click any parcel** for a popup card: survey number, village, mandal, district, area
  and centre point, with "Zoom to parcel" and a Google Maps link. On a phone the details
  open in a sheet at the bottom.
- Zoomed in, the map draws the parcels of every village in view, so you can also
  browse without the filters. Survey numbers appear on the parcels as you zoom in.
- Basemaps: **Streets** (OpenStreetMap), **Satellite**, and a tilted **3D** view.

## Run it

The parcel data is in the repository (`public/data/`, 180 MB in 35 files), so a clone
is ready to run.

Needs Node.js 20.19+ or 22.12+.

```
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

```
npm run build      # production build in dist/
npm run preview    # serve that build locally
```

The build copies `public/data` (180 MB) into `dist/`. `dist/` can be hosted on any static file host.

## How 3.8 million parcels stay fast

The browser never loads the whole state. `public/data` holds:

| File | Contents |
| --- | --- |
| `index.json` (1 MB) | Districts > mandals > villages, with parcel counts, extents, and where each village's rows start in its district file |
| `parcels/<district>.parquet` (34 files, 0.1 to 11 MB) | Every parcel of the district: a unique `GIS_ID`, names, survey number and outline. One row group per mandal |

The app loads `index.json` once. To draw a village it reads the footer of that
district's Parquet file, then only the row group of the village's mandal, using HTTP
range requests (typically 0.2 to 1 MB). The ten most recent mandals are kept, so
neighbouring villages need no new download. Loaded villages are cached and the least
recently used are dropped after 150,000 parcels. Reading is done by
[hyparquet](https://github.com/hyparam/hyparquet) with its zstd decompressor.

Any static host works as long as it answers range requests (GitHub Pages, Netlify,
Cloudflare, S3 and `npm run preview` all do).

### Sharing the data

Every parcel has a unique, stable `GIS_ID` of the form `TG-<village id>-<parcel>`
(for example `TG-00116-0009`). It is shown on the parcel card and carried into GeoJSON.

The Parquet files are ordinary Parquet (zstd), readable by pandas, DuckDB, Polars,
Spark or pyarrow. Outlines are stored compactly; columns are described at the top of
`scripts/build-parquet.py`. To get GeoJSON for QGIS or similar:

```
pip install pyarrow
python scripts/parquet_to_geojson.py public/data/parcels/adilabad.parquet adilabad.geojson
python scripts/parquet_to_geojson.py public/data/parcels/adilabad.parquet shamshabad.geojson --village Shamshabad
```

| Data | Count |
| --- | --- |
| Parcels drawn | 3,823,192 |
| Parcels in the source without a usable outline (left out) | 283 |
| Villages / mandals / district names | 10,852 / 643 / 34 |

### Rebuilding the data

`public/data` is built from a CSV with the columns
`WKT, State, District, Mandal, Village, Survey_No`:

```
perl scripts/build-data.pl /path/to/parcels_wkt.csv
```

It needs only Perl and takes a few minutes. It writes `index.json` and per-village JSON
in `public/data/v/`. Then pack those into Parquet (needs `pip install pyarrow`, about
three minutes):

```
python scripts/build-parquet.py public/data
```

`public/data/v/` is then no longer needed and is ignored by git.

## Project layout

```
index.html               page shell
src/main.jsx             entry
src/App.jsx              filter state, what is highlighted, where the camera goes
src/components/
  MapView.jsx            the map, parcel layers, loading by village, popup
  FilterPanel.jsx        village search, the four filters, summary and colour key
  Combobox.jsx           type-to-filter select used by the search and filters
  ParcelCard.jsx         parcel details (popup card, or bottom sheet on a phone)
  MapTools.jsx           Streets / Satellite / 3D
  StatusPill.jsx         the hint at the bottom of the map
src/lib/
  data.js                reads index.json and the Parquet files, with a cache
  geo.js                 area, centre, bounds, number formats
  basemap.js             basemap style and parcel colours
src/styles.css           design tokens and all styles
scripts/build-data.pl    CSV -> index.json + per-village JSON
scripts/build-parquet.py per-village JSON -> one Parquet file per district
scripts/parquet_to_geojson.py  Parquet -> GeoJSON, for sharing
DESIGN.md                the design decisions
```

## Things to know

- **Reference mapping, not a legal survey.** Outlines come from the TGRAC Bhunaksha
  parcel map (fetched 29 November 2026). Area and centre in the popup are measured from
  the outline and are approximate.
- **Base survey numbers.** Parcels carry numbers such as `83` or `133/1`, not the
  sub-divisions listed on Bhu Bharati. 3.4% of parcels (rivers, roads, village sites)
  have no number.
- **District names** follow the source: Warangal appears as `Warangal Rural` and
  `Warangal Urban`, and there are stray `Warangal` (263 parcels) and `Hyderabad`
  (1 parcel) labels.
- **Basemap services.** Streets tiles and fonts come from OpenFreeMap (OpenStreetMap
  data); satellite imagery from Esri World Imagery. Both are loaded from their public
  servers at run time, so the map needs an internet connection. Check Esri's terms
  before using the satellite layer in a public or commercial product.
- **3D** tilts the camera; the streets basemap shows buildings with height where
  OpenStreetMap has them. There is no terrain relief.

## Testing status

- `npm install`, `npm run dev` and `npm run build` run cleanly on Node.js 22.
- The app was run in headless Chromium against the real data (desktop 1440×900 and a
  390×844 phone): village search, the four filters, parcel picking, satellite and 3D.

## Design skills

Three agent skills guided the design and are included under `.agents/skills/`:

| Skill | Source | Included |
| --- | --- | --- |
| taste-skill (`design-taste-frontend`) | `Leonxlnx/taste-skill` | `SKILL.md` and `references/` only |
| impeccable | `pbakaus/impeccable` | Full skill folder |
| Emil Kowalski's skills (`animate`, `emil-design-eng`, and others) | `emilkowalski/skills` | All skills |

They were fetched with `git` on 29 November 2026 instead of `npx skills add`, for the
same reason as above. taste-skill's page-building assets and Node scripts (39 MB) are
left out; `npx skills add Leonxlnx/taste-skill` installs the full copy. Each keeps its
own licence file. `DESIGN.md` records how they were applied.
