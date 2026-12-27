import type { Db } from './connect';
import type { Bounds, ClusterPin, CostConfig, Histogram, LngLat, Listing, ListingCard, PointPin, SearchResponse } from '../types';
import { SCORE_KEYS } from '../types';
import { closeRing, decodeRing } from '../geo';
import { DEFAULT_WEIGHTS, PAGE_SIZE, filterChips, without, type Filters, type Sort, type Weights } from '../search-params';
import { PLACES, reachMetres } from '../places';

export interface SearchQuery {
  filters: Filters; sort: Sort; weights: Weights; bounds: Bounds; zoom: number; page: number; area: string | null; draw: string | null;
}

/** Points are sent one by one up to this many; above it, or when zoomed far out, the map gets clusters. */
export const MAX_POINTS = 1200;
export const CLUSTER_BELOW_ZOOM = 11.2;
const BINS = 28;

class Params {
  values: unknown[] = [];
  add(v: unknown) { this.values.push(v); return `$${this.values.length}`; }
}

const overallSql = (w: Weights) => {
  const cols = SCORE_KEYS.filter((k) => w[k] > 0);
  const top = cols.map((k) => `coalesce(score_${k} * ${w[k]}, 0)`).join(' + ');
  const bottom = cols.map((k) => `case when score_${k} is null then 0 else ${w[k]} end`).join(' + ');
  return `round((${top}) / nullif(${bottom}, 0), 1)`;
};

/** Filter conditions. Price is returned apart, because the price histogram ignores it. */
function conditions(q: SearchQuery, p: Params) {
  const f = q.filters;
  const [w, s, e, n] = q.bounds;
  const where = [`geom && st_makeenvelope(${[w, s, e, n].map((v) => `${p.add(v)}::float8`).join(', ')}, 4326)`, `mode = ${p.add(f.mode)}`];
  const any = (col: string, values: unknown[], cast: string) => where.push(`${col} = any(${p.add(`{${values.map((v) => `"${v}"`).join(',')}}`)}::${cast}[])`);
  const cmp = (col: string, op: string, v: number | undefined) => { if (v !== undefined) where.push(`${col} ${op} ${p.add(v)}`); };
  if (f.type) any('type', f.type, 'text');
  if (f.bhk) { const five = f.bhk.includes(5); where.push(`(bhk = any(${p.add(`{${f.bhk.join(',')}}`)}::smallint[])${five ? ' or bhk >= 5' : ''})`); }
  cmp('baths', '>=', f.baths); cmp('size_sqft', '>=', f.minSize); cmp('size_sqft', '<=', f.maxSize);
  if (f.possession) {
    const parts = { ready: `status = 'ready'`, under1: `(possession_date > current_date and possession_date <= current_date + interval '1 year')`, '1to3': `(possession_date > current_date + interval '1 year' and possession_date <= current_date + interval '3 years')` };
    where.push(`(${f.possession.map((x) => parts[x]).join(' or ')})`);
  }
  if (f.facing) any('facing', f.facing, 'text');
  if (f.furnishing) any('furnishing', f.furnishing, 'text');
  if (f.approval) any('approval', f.approval, 'text');
  cmp('floor', '>=', f.minFloor); cmp('age_years', '<=', f.maxAge); cmp('parking', '>=', f.parking);
  if (f.gated) where.push('gated'); if (f.rera) where.push('rera_registered');
  cmp('score_schools', '>=', f.minSchools); cmp('score_commute', '>=', f.minCommute); cmp('score_sunlight', '>=', f.minSunlight); cmp('score_flood', '>=', f.minFlood);
  const place = PLACES.find((x) => x.id === f.commuteTo);
  if (place) where.push(`st_dwithin(geom::geography, st_setsrid(st_makepoint(${p.add(place.at[0])}::float8, ${p.add(place.at[1])}::float8), 4326)::geography, ${p.add(reachMetres(f.commuteBy ?? 'car', f.commuteMax ?? 30))}::float8)`);
  // An outline narrows the view: results are inside the visible map AND inside the outline.
  if (q.area) where.push(`st_covers((select geom from konu.areas where id = ${p.add(q.area)}), geom)`);
  const ring: LngLat[] | null = q.draw ? decodeRing(q.draw) : null;
  if (ring) where.push(`st_covers(st_makevalid(st_setsrid(st_geomfromgeojson(${p.add(JSON.stringify({ type: 'Polygon', coordinates: [closeRing(ring)] }))}), 4326)), geom)`);
  const price: string[] = [];
  if (f.minPrice !== undefined) price.push(`price >= ${p.add(f.minPrice)}::bigint`);
  if (f.maxPrice !== undefined) price.push(`price <= ${p.add(f.maxPrice)}::bigint`);
  return { where: where.join(' and '), price: price.join(' and ') || 'true' };
}

const ORDER: Record<Sort, string> = {
  recommended: 'overall desc nulls last, listed_at desc', newest: 'listed_at desc', priceAsc: 'price asc', priceDesc: 'price desc',
  area: 'size_sqft desc', perSqft: 'price::float8 / size_sqft asc', score: 'overall desc nulls last',
};

const CARD = `id, is_demo, mode, type, title, status, price::float8 as price, bhk, baths, carpet_sqft, builtup_sqft, super_sqft, land_sqyd, size_sqft, facing, floor, total_floors,
  to_char(possession_date, 'YYYY-MM-DD') as possession_date, gated, rera_registered, approval, locality, address, building_id, building_name, photos,
  to_char(listed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as listed_at, st_x(geom) as lng, st_y(geom) as lat, scores, overall::float8 as overall`;
const FULL = `${CARD}, description, age_years, parking, furnishing, area_id, price_history`;

type Raw = Record<string, unknown>;
const camel = (k: string) => k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
function toCard<T extends ListingCard>(row: Raw): T {
  const o = Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), v])) as unknown as T;
  o.scoresMissing = o.scores.filter((s) => s.value === null).length;
  return o;
}

export async function search(db: Db, q: SearchQuery): Promise<SearchResponse> {
  const p = new Params();
  const c = conditions(q, p);
  const order = `${ORDER[q.sort]}, id`;
  const far = q.zoom < CLUSTER_BELOW_ZOOM;
  // About 96 screen pixels per grid cell on a 512 px world tile.
  const cell = p.add((360 / (512 * 2 ** q.zoom)) * 96);
  const offset = p.add(q.page * PAGE_SIZE);
  // One statement, one snapshot: the count, list, histogram and pins cannot disagree.
  const [row] = await db.query<Raw>(`
    with base as materialized (select l.*, ${overallSql(q.weights)} as overall from konu.listings l where ${c.where}),
    hits as materialized (select * from base where ${c.price}),
    stats as (select count(*)::int as total, percentile_cont(0.5) within group (order by price)::float8 as median from hits),
    span as (select min(price)::float8 as lo, max(price)::float8 as hi from base),
    bins as (
      select least(${BINS - 1}, floor(case when hi > lo then (ln(price) - ln(lo)) / (ln(hi) - ln(lo)) * ${BINS} else 0 end))::int as bin, count(*)::int as n
      from base, span group by 1),
    page as (select ${CARD}, row_number() over (order by ${order}) as rn from hits order by ${order} limit ${PAGE_SIZE} offset ${offset}),
    use_clusters as (select (${far} and total > 12) or total > ${MAX_POINTS} as yes from stats),
    clusters as (
      select floor(st_x(geom) / ${cell}::float8)::int as gx, floor(st_y(geom) / ${cell}::float8)::int as gy, avg(st_x(geom)) as lng, avg(st_y(geom)) as lat, count(*)::int as count,
        percentile_cont(0.5) within group (order by price)::float8 as median, min(st_x(geom)) as w, min(st_y(geom)) as s, max(st_x(geom)) as e, max(st_y(geom)) as n
      from hits where (select yes from use_clusters) group by 1, 2),
    points as (
      select id, st_x(geom) as lng, st_y(geom) as lat, price::float8 as price, building_id, type, status = 'new' as is_new, (row_number() over (order by ${order}))::int as rank
      from hits where not (select yes from use_clusters))
    select stats.total, stats.median, span.lo, span.hi, (select yes from use_clusters) as clustered,
      (select coalesce(jsonb_agg(to_jsonb(page) order by rn), '[]') from page) as items,
      (select coalesce(jsonb_agg(to_jsonb(bins)), '[]') from bins) as bins,
      (select coalesce(jsonb_agg(to_jsonb(clusters)), '[]') from clusters) as clusters,
      (select coalesce(jsonb_agg(to_jsonb(points) order by rank), '[]') from points) as points
    from stats, span`, p.values);
  const r = row as { total: number; median: number | null; lo: number | null; hi: number | null; clustered: boolean; items: Raw[]; bins: { bin: number; n: number }[]; clusters: (ClusterPin & { gx: number; gy: number; w: number; s: number; e: number; n: number })[]; points: Raw[] };

  let histogram: Histogram | null = null;
  if (r.lo !== null && r.hi !== null) {
    const counts = new Array<number>(BINS).fill(0);
    for (const b of r.bins) counts[b.bin] = b.n;
    histogram = { min: r.lo, max: r.hi, counts };
  }
  const chips = filterChips(q.filters);
  const relax = r.total > 0 ? [] : (await Promise.all(chips.map(async (chip) => {
    const rp = new Params();
    const rc = conditions({ ...q, filters: without(q.filters, chip.keys) }, rp);
    const [n] = await db.query<{ total: number }>(`select count(*)::int as total from konu.listings where ${rc.where} and ${rc.price}`, rp.values);
    return { filter: chip.keys.join(','), label: chip.label, total: n?.total ?? 0 };
  }))).filter((x) => x.total > 0).sort((a, b) => b.total - a.total).slice(0, 3);

  return {
    total: r.total, median: r.median, histogram, relax,
    items: r.items.map((x) => toCard<ListingCard>(x)),
    pins: r.clustered
      ? { kind: 'clusters', clusters: r.clusters.map((x) => ({ key: `${x.gx}:${x.gy}`, lng: x.lng, lat: x.lat, count: x.count, median: x.median, bounds: [x.w, x.s, x.e, x.n] })) }
      : { kind: 'points', points: r.points.map((x) => ({ id: x.id, lng: x.lng, lat: x.lat, price: x.price, buildingId: x.building_id, type: x.type, isNew: x.is_new, rank: x.rank }) as PointPin) },
  };
}

const withOverall = (w: Weights = DEFAULT_WEIGHTS) => `(select l.*, ${overallSql(w)} as overall from konu.listings l) x`;
export async function getListings(db: Db, ids: string[]): Promise<Listing[]> {
  const rows = await db.query<Raw>(`select ${FULL} from ${withOverall()} where id = any(string_to_array($1, ','))`, [ids.join(',')]);
  const by = new Map(rows.map((x) => [x.id as string, toCard<Listing>(x)]));
  return ids.flatMap((id) => by.get(id) ?? []);
}
export async function unitsIn(db: Db, buildingId: string): Promise<ListingCard[]> {
  return (await db.query<Raw>(`select ${CARD} from ${withOverall()} where building_id = $1 order by floor, id`, [buildingId])).map((x) => toCard<ListingCard>(x));
}
/** Same mode and type, nearest first, weighted by how close the price is. */
export async function similar(db: Db, l: Listing, limit = 4): Promise<ListingCard[]> {
  return (await db.query<Raw>(`select ${CARD} from ${withOverall()} where id <> $1 and mode = $2 and type = $3 and (building_id is null or building_id is distinct from $4)
    order by st_distance(geom, (select geom from konu.listings where id = $1)) * 20 + abs(ln(price::float8 / $5::float8)), id limit ${limit}`, [l.id, l.mode, l.type, l.buildingId, l.price])).map((x) => toCard<ListingCard>(x));
}
export async function inArea(db: Db, areaId: string, limit = 24): Promise<{ total: number; items: ListingCard[] }> {
  const [n] = await db.query<{ total: number }>('select count(*)::int as total from konu.listings where area_id = $1', [areaId]);
  const items = (await db.query<Raw>(`select ${CARD} from ${withOverall()} where area_id = $1 order by overall desc nulls last, id limit ${limit}`, [areaId])).map((x) => toCard<ListingCard>(x));
  return { total: n?.total ?? 0, items };
}
/** Buy, Rent and everything about homes stay hidden until there is one. */
export const hasHomes = async (db: Db) => (await db.query<{ yes: boolean }>('select exists (select 1 from konu.listings) as yes'))[0]!.yes;

export async function costConfig(db: Db): Promise<CostConfig> {
  const [r] = await db.query<Raw>(`select to_char(effective_date, 'YYYY-MM-DD') as effective_date, interest_rate::float8, loan_years, down_payment_pct::float8, stamp_duty_pct::float8, transfer_duty_pct::float8, registration_pct::float8, source_name, source_url
    from konu.cost_config where effective_date <= current_date order by effective_date desc limit 1`);
  if (!r) throw new Error('cost_config has no row in effect');
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [camel(k), v])) as unknown as CostConfig;
}
