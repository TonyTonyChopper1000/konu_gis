# KONU property search

A map-first property search for Hyderabad. It opens on **real projects** with what the official records say about them.
The list, the count and the pins always describe the same places: the ones on the map right now.

| Address | What it is |
| --- | --- |
| `/search` | Real projects on the map, found by place, name or RERA number. Buy and Rent (`?mode=buy`, `?mode=rent`) appear once a home is listed |
| `/property/<id>` | One home, once KONU lists some: pictures, cost, scores with their sources |
| `/project/<id>` | A real project, for information only: facts, legal record, survey parcels, papers to check, site layout. `<id>` is a name or a RERA number |
| `/sources` | Where every record comes from, when it was read, what is missing and how to check it |
| `/homes/<area>` | The projects in one locality |

**Everything shown is real.** Every fact about a project has a source and a date, and none is offered for sale. There are
no homes for sale or rent yet, so Buy, Rent and Ask stay hidden until the `listings` table has a row.
`tests/fixtures/homes.ts` makes homes up for the browser tests only; every build deletes rows marked `is_demo`.

## The real records

| Source | File | Made by |
| --- | --- | --- |
| TG RERA public project map, 1,055 registered projects | `data/rera.json` | `python3 scripts/build-rera.py <map.json> <date read>` (needs `pyarrow`) |
| My Home Constructions project pages, 17 projects | `data/projects.json` | `node scripts/build-projects.mjs` |
| Asking prices on Square Yards and NoBroker, 14 projects | `data/asking.json` | by hand from each page, with its month |
| Amenities and travel times from the builder’s pages | `data/project-details.json` | `python3 -I scripts/build-details.py <folder> <date> <out>` |
| Bhu Naksha parcels from TGRAC | `public/data/parcels` | see "Rebuilding the data" below |

`map.json` is the project list the public RERA map page loads. To refresh, save it again, run the script with the new
date, run the tests and deploy.

Bhu Bharati (owners, pahani), encumbrance certificates, the prohibited list, RERA certificates and court cases are **not**
in the app. Those sites refuse automatic requests or ask a person to read a picture. Each project page gives the steps.

## Deed history

`land_documents` holds one row per registered document for a piece of land, and each project page shows them oldest
first, with missing links and years nobody searched. It starts empty: nothing is filled in without a paper behind it.

```
npm run land:sheet -- land-sheet.csv    # one row per project, with its survey numbers, ready to fill in
npm run land:load -- land-sheet.csv     # checks every row and saves to DATABASE_URL, or saves nothing
```

One row is one document; copy the row to add more. Dates are written 2009-04-30. Leave `kind` empty on rows not filled
in. **Never commit a filled sheet**: it names private people and this repository is public. The site does not show
names, amounts or notes.

## Run it

Needs Node.js 20.19+ or 22.12+.

```
npm install
npm run dev        # http://localhost:3000
npm run check      # types, lint, unit tests
npm run build && npm run e2e
```

With no settings the app runs on a database inside the server process (PGlite with PostGIS). That copy forgets enquiries
when the server restarts, so connect a database before real use.

**On Vercel:** open the project's Storage tab, create a Neon Postgres database in Singapore (the site's functions run
there too, see `vercel.json`), connect it to the project, then redeploy. The build creates the tables and loads the real
projects. Nothing else to run. Enquiries are never touched by later builds. If previews share the production database,
their builds refresh the same project table, so give previews their own Neon branch.

| Setting | Use |
| --- | --- |
| `DATABASE_URL` | Neon, Supabase or any Postgres with PostGIS. `npm run build` sets it up; `npm run db:setup` does it by hand |
| `DATABASE_URL_UNPOOLED` | Optional direct connection for creating tables. Neon adds it |
| `NEXT_PUBLIC_SITE_URL` | Public address, for links and the sitemap |
| `KONU_LEAD_WEBHOOK_URL`, `KONU_LEAD_WEBHOOK_SECRET` | Where enquiries are sent, and the key that signs them |
| `IP_HASH_SALT` | Random text used to hash addresses for the enquiry limit |
| `ANTHROPIC_API_KEY`, `ASK_MODEL` | Optional. With both, Ask uses that model; otherwise it uses built-in rules |

All tables live in their own schema: `konu`, or `konu_preview` for Vercel preview deployments. Nothing outside it is read or changed, so the database can be shared with another app.

The design rules, data rules and what is not finished are in [docs/property-search.md](docs/property-search.md).

---

# The survey parcel data

The search map draws these parcels itself. The separate survey map that used to be at `/parcels` has been removed, and
that address now leads to `/search`. The notes below on that page's own screens are history; the data notes still apply.

- **Search any village** by name, or choose **District → Mandal → Village → Survey
  number**. The parcels of the chosen mandal or village are drawn and tinted; a chosen
  survey number is zoomed to and highlighted.
- **Click any parcel** for a popup card: survey number, village, mandal, district, area
  and centre point, with "Zoom to parcel" and a Google Maps link. On a phone the details
  open in a sheet at the bottom.
- Zoomed in, the map draws the parcels of every village in view, so you can also
  browse without the filters. Survey numbers appear on the parcels as you zoom in.
- Basemaps: **Streets** (OpenStreetMap) and **Satellite**. The map is always flat, seen from above.

The parcel data is in the repository (`public/data/`, 180 MB in 35 files), so a clone is ready to run.

## Telangana and GHMC

The panel has two tabs above the filters:

| Tab | Data | Steps | Number |
| --- | --- | --- | --- |
| **Telangana** | Statewide TGRAC parcels (`public/data/parcels/`) | District → Mandal → Village → Survey number | Survey number |
| **GHMC** | Town survey (inside the city) and ORR cadastral (out to the Outer Ring Road), `public/data/ghmc/` | Town survey: District → Mandal → Ward → Block → TS number. ORR: District → Mandal → Village → Survey number | TS number (town survey), survey number (ORR) |

The two data sets are kept separate, so the statewide data is unchanged. In the GHMC
tab both layers are drawn together: town survey in indigo, ORR in amber. The tab uses
an indigo accent so the mode is clear.

GHMC data (8.6 MB in 5 Parquet files):

| Layer | Parcels | GIS_ID | Extra columns |
| --- | --- | --- | --- |
| Town survey | 147,217 in 2,792 ward/block areas, 16 mandals | `GH-TS-<area>-<parcel>` | `TS_No`, `ward`, `block`, `govt_land`, `ulc` |
| ORR cadastral | 63,683 in 279 villages | `GH-ORR-<area>-<parcel>` | `survey_no`, `type`, `description` |

Notes on the GHMC source:

- The town survey file's `Survey_No` is the **TS number**; it is stored as `TS_No`.
- 33 town survey and 3 ORR rows are left out: their outlines collapse to slivers under
  3 points at 11 cm precision.
- 6,310 town survey and 3,846 ORR parcels have no number in the source.
- Ward and block names are kept as published in the Parquet files; the Ward and Block
  filter menus show tidied labels (`WARD-30`, `Ward-30`, `WADR-30` → "Ward 30").
- 24 town survey rows have no mandal or ward/block and 5 ORR rows no district; they
  are listed under "Not given".
- The ORR file uses pre-2016 district names (Patancheruvu under Medak, Malkajgiri
  under Rangareddy), as published.
- Tirumalagiri is not covered (the town survey layer stops at about latitude 17.456).
- About 33,200 ORR parcels also appear in the statewide data. The tabs keep the two
  apart, so nothing is drawn twice.

Rebuild with `python scripts/build-ghmc.py ghmc_town_survey_wkt.csv ghmc_orr_cadastral_wkt.csv`
(needs pyarrow, takes about 20 seconds). It fails if any GIS_ID repeats.

GIS_IDs are unique across everything: statewide `TG-…`, GHMC `GH-TS-…` and `GH-ORR-…`.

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
Cloudflare, S3 and `npm start` all do).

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
src/parcels/lib/
  data.js                reads index.json and the Parquet files, with a cache
  geo.js                 area, centre, bounds, number formats
scripts/build-data.pl    CSV -> index.json + per-village JSON
scripts/build-parquet.py per-village JSON -> one Parquet file per district
scripts/build-ghmc.py    GHMC town survey + ORR CSVs -> public/data/ghmc/
scripts/parquet_to_geojson.py  Parquet -> GeoJSON, for sharing (any of the files)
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
  data); satellite imagery, on the map and in the pictures on project cards, from Esri World Imagery. Both are loaded from their public
  servers at run time, so the map needs an internet connection. Check Esri's terms
  before relying on it in a commercial product: Esri may require an account.
- **Project pages.** `data/nearby.json` comes from `node scripts/build-nearby.mjs <date>`; `data/project-more.json` holds
  facts typed in from the builder's page; `data/pictures.json` lists photos with their photographer and licence. Add only pictures we may use.

## 3D view

Project pages with a traced plan and published floor counts have a "3D view" section. It loads only when someone presses "Open the site in 3D"; pictures always come first. The model is ours, not the builder's, and the page says so. The map stays flat.
