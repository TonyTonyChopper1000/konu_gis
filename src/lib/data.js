// Loads the static parcel data in public/data (built by scripts/build-data.pl).

const BASE = import.meta.env?.BASE_URL ?? '/';
const SCALE = 1_000_000;        // stored coordinates are degrees x 1,000,000
const ID_STRIDE = 4096;         // larger than the parcel count of any village
const MAX_CACHED_PARCELS = 150_000;

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

const displayName = (name) => name.replace(/_/g, ' ');

let indexPromise;

/** The district > mandal > village tree, plus a flat list of villages. */
export function loadIndex() {
  indexPromise ??= fetchJson(`${BASE}data/index.json`).then((raw) => {
    const villages = [];
    const districts = raw.districts.map((d) => {
      const district = { name: d.n, label: displayName(d.n), count: d.c, box: d.b, mandals: [] };
      district.mandals = d.m.map((m) => {
        const mandal = { name: m.n, label: displayName(m.n), count: m.c, box: m.b, district, villages: [] };
        mandal.villages = m.v.map((v) => {
          const village = { id: v.i, name: v.n, label: displayName(v.n), count: v.c, box: v.b, mandal, district };
          villages[v.i] = village;
          return village;
        });
        return mandal;
      });
      return district;
    });
    const box = districts.reduce(
      (all, d) => [
        Math.min(all[0], d.box[0]), Math.min(all[1], d.box[1]),
        Math.max(all[2], d.box[2]), Math.max(all[3], d.box[3]),
      ],
      [180, 90, -180, -90],
    );
    return {
      state: raw.state, parcels: raw.parcels, group: raw.group, box, districts, villages,
    };
  });
  return indexPromise;
}

// A ring is stored as [x0, y0, dx1, dy1, ...] without its closing point.
function decodeRing(flat) {
  const points = flat.length / 2;
  const ring = new Array(points + 1);
  let x = 0;
  let y = 0;
  for (let i = 0; i < points; i += 1) {
    x += flat[2 * i];
    y += flat[2 * i + 1];
    ring[i] = [x / SCALE, y / SCALE];
  }
  ring[points] = ring[0];
  return ring;
}

const bySurvey = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function decodeVillage(village, raw) {
  const surveys = new Map();    // survey number -> positions in `features`
  const features = raw.p.map(([survey, polygons], i) => {
    const coordinates = polygons.map((rings) => rings.map(decodeRing));
    if (survey) {
      const list = surveys.get(survey);
      if (list) list.push(i); else surveys.set(survey, [i]);
    }
    return {
      type: 'Feature',
      id: village.id * ID_STRIDE + i,
      properties: { s: survey, v: village.id, i },
      geometry: coordinates.length === 1
        ? { type: 'Polygon', coordinates: coordinates[0] }
        : { type: 'MultiPolygon', coordinates },
    };
  });
  return {
    village,
    features,
    surveys,
    surveyList: [...surveys.keys()].sort(bySurvey.compare),
  };
}

const cache = new Map();    // village id -> { promise, parcels }; Map order doubles as "least recently used"

/** All parcels of one village as GeoJSON features. Cached. */
export function loadVillage(village, group) {
  const hit = cache.get(village.id);
  if (hit) {
    cache.delete(village.id);
    cache.set(village.id, hit);
    return hit.promise;
  }
  const url = `${BASE}data/v/${Math.floor(village.id / group)}/${village.id}.json`;
  const entry = { parcels: village.count };
  entry.promise = fetchJson(url)
    .then((raw) => decodeVillage(village, raw))
    .catch((error) => {
      cache.delete(village.id);    // let a later attempt try again
      throw error;
    });
  cache.set(village.id, entry);
  return entry.promise;
}

/** Forget the least recently used villages once the cache grows large. */
export function trimCache(keepIds) {
  let total = 0;
  for (const entry of cache.values()) total += entry.parcels;
  for (const [id, entry] of cache) {
    if (total <= MAX_CACHED_PARCELS) break;
    if (keepIds.has(id)) continue;
    cache.delete(id);
    total -= entry.parcels;
  }
}

export const villageIdOf = (featureId) => Math.floor(featureId / ID_STRIDE);
