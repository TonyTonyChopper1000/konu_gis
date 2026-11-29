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

> **Data is not in git.** `public/data/` (about 500 MB, 10,853 files) is listed in
> `.gitignore`. Copy it in from `telangana-parcel-map.zip` before running:
> unzip the archive and place its `public/data/` folder at `public/data/` here.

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

The build copies `public/data` (about 500 MB, 10,853 files) into `dist/`, so it takes a
little while. `dist/` can be hosted on any static file host.

## How 3.8 million parcels stay fast

The browser never loads the whole state. `public/data` holds:

| File | Contents |
| --- | --- |
| `index.json` (0.9 MB) | Districts > mandals > villages, with parcel counts and extents |
| `v/<group>/<id>.json` | One file per village: each parcel's survey number and outline |

The app loads `index.json` once, then only the village files it needs: the chosen
village or mandal, plus the villages in view once you zoom past level 12.5. A typical
village file is 40 KB; the largest village has 3,139 parcels. Loaded villages are cached
and the least recently used are dropped after 150,000 parcels.

Outlines are stored compactly (whole-number coordinates at about 11 cm, each point as a
difference from the previous one) and decoded in `src/lib/data.js`.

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

It needs only Perl and takes a few minutes.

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
  data.js                loads and decodes public/data, with a cache
  geo.js                 area, centre, bounds, number formats
  basemap.js             basemap style and parcel colours
src/styles.css           design tokens and all styles
scripts/build-data.pl    CSV -> public/data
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
