import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, loadListings, migrate, type Db } from '@/lib/db/connect';
import { getListings, hasHomes, search, type SearchQuery } from '@/lib/db/search';
import { DEFAULT_WEIGHTS, PAGE_SIZE } from '@/lib/search-params';
import { encodeRing, inRing } from '@/lib/geo';
import type { Area, Bounds, LngLat } from '@/lib/types';
import areas from '@data/areas.json';
import { seedListings } from '../fixtures/homes';

let db: Db;
const ALL: Bounds = [77.8, 17, 79, 17.8];
const q = (over: Partial<SearchQuery> = {}): SearchQuery => ({ filters: { mode: 'buy' }, sort: 'recommended', weights: DEFAULT_WEIGHTS, bounds: ALL, zoom: 13, page: 0, area: null, draw: null, ...over });
const rect = (e: number): LngLat[] => [[0, 0], [e, 0], [e, 4], [0, 4]];

let startsEmpty: boolean;
beforeAll(async () => { db = await connect({ url: '' }); startsEmpty = !(await hasHomes(db)); await loadListings(db, seedListings(areas as unknown as Area[])); });
afterAll(() => db.close());

describe('counting rules', () => {
  // The fixed grid from the product brief, in units of 0.01 degrees near the equator.
  const u = 0.01;
  beforeAll(async () => {
    const xs = [1, 2, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    for (const [i, x] of xs.entries()) {
      await db.query(`insert into konu.listings (id, mode, type, title, description, status, price, size_sqft, address, locality, building_id, listed_at, geom)
        values ($1, 'buy', 'flat', 't', 'd', 'ready', $2, 1000, 'a', 'l', $3, now(), st_setsrid(st_makepoint($4::float8, $5::float8), 4326))`,
      [`T-${'ABCDEFGHIJKL'[i]}`, 1_000_000 + i, x === 2 ? 'T-BLD' : null, x * u, 2 * u]);
    }
  });
  afterAll(() => db.query(`delete from konu.listings where id like 'T-%'`));
  const view = (e: number): Bounds => [0, 0, e * u, 4 * u];
  const ring = (e: number) => encodeRing(rect(e).map(([x, y]) => [x * u, y * u]));
  it('gives 8, 5, 8 with the city outline, 12 without it, and 3 in the small drawn area', async () => {
    const total = async (b: Bounds, draw: string | null) => (await search(db, q({ bounds: b, draw }))).total;
    expect(await total(view(13), ring(8.5))).toBe(8);
    expect(await total(view(5.5), ring(8.5))).toBe(5);
    expect(await total(view(13), ring(8.5))).toBe(8);
    expect(await total(view(13), null)).toBe(12);
    expect(await total(view(13), ring(3))).toBe(3);
  });
});

describe('one response feeds everything', () => {
  it('has the same number of homes in the count, the list pages, the pins and the histogram', async () => {
    const r = await search(db, q());
    expect(r.total).toBeGreaterThan(100);
    expect(r.pins.kind).toBe('points');
    if (r.pins.kind === 'points') expect(r.pins.points).toHaveLength(r.total);
    expect(r.histogram!.counts.reduce((a, b) => a + b, 0)).toBe(r.total);
    const seen = new Set<string>();
    for (let page = 0; page * PAGE_SIZE < r.total; page++) for (const i of (await search(db, q({ page }))).items) seen.add(i.id);
    expect(seen.size).toBe(r.total);
  });
  it('clusters add up to the count', async () => {
    const r = await search(db, q({ zoom: 9 }));
    expect(r.pins.kind).toBe('clusters');
    if (r.pins.kind === 'clusters') expect(r.pins.clusters.reduce((a, c) => a + c.count, 0)).toBe(r.total);
  });
  it('keeps the histogram when only the price filter changes', async () => {
    const all = await search(db, q());
    const some = await search(db, q({ filters: { mode: 'buy', maxPrice: 10_000_000 } }));
    expect(some.total).toBeLessThan(all.total);
    expect(some.histogram).toEqual(all.histogram);
    expect(some.items.every((i) => i.price <= 10_000_000)).toBe(true);
  });
});

describe('filters and sorting', () => {
  it('returns only homes inside a named area', async () => {
    const kokapet = (areas as unknown as Area[]).find((a) => a.id === 'kokapet')!;
    const r = await search(db, q({ area: 'kokapet' }));
    expect(r.total).toBeGreaterThan(0);
    expect(r.items.every((i) => inRing([i.lng, i.lat], kokapet.ring))).toBe(true);
  });
  it('applies every filter together', async () => {
    const r = await search(db, q({ filters: { mode: 'buy', type: ['flat', 'villa'], bhk: [3, 5], gated: true, minSunlight: 5, parking: 1, commuteTo: 'hitec-city', commuteBy: 'car', commuteMax: 60 } }));
    expect(r.total).toBeGreaterThan(0);
    for (const i of r.items) {
      expect(['flat', 'villa']).toContain(i.type);
      expect(i.bhk === 3 || i.bhk! >= 5).toBe(true);
      expect(i.gated).toBe(true);
      expect(i.scores.find((s) => s.key === 'sunlight')!.value).toBeGreaterThanOrEqual(5);
    }
  });
  it('names the filter to relax when nothing matches', async () => {
    const r = await search(db, q({ filters: { mode: 'buy', type: ['farmland'], bhk: [3] } }));
    expect(r.total).toBe(0);
    expect(r.items).toEqual([]);
    expect(r.relax.map((x) => x.label).sort()).toEqual(['3 BHK', 'Farmland']);
    expect(r.relax.every((x) => x.total > 0)).toBe(true);
  });
  it('sorts by price and re-ranks when the score weights change', async () => {
    const asc = (await search(db, q({ sort: 'priceAsc' }))).items.map((i) => i.price);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const flood = await search(db, q({ sort: 'score', weights: { schools: 0, commute: 0, sunlight: 0, flood: 5, walk: 0 } }));
    const top = flood.items[0]!;
    expect(top.overall).toBe(top.scores.find((s) => s.key === 'flood')!.value);
  });
  it('averages only the scores that exist', async () => {
    const r = await search(db, q());
    const item = r.items.find((i) => i.scoresMissing > 0 && i.overall !== null)!;
    const values = item.scores.flatMap((s) => s.value ?? []);
    expect(item.overall).toBeCloseTo(values.reduce((a, b) => a + b, 0) / values.length, 0);
  });
  it('survives a drawn outline that crosses itself', async () => {
    const bow = encodeRing([[78.2, 17.3], [78.5, 17.6], [78.5, 17.3], [78.2, 17.6]]);
    expect((await search(db, q({ draw: bow }))).total).toBeGreaterThan(0);
  });
});

describe('made-up homes', () => {
  it('are never loaded by the app itself', () => { expect(startsEmpty).toBe(true); });
  it('are flagged in the fixture and carry no RERA number', async () => {
    const [row] = await db.query<{ n: number }>("select count(*)::int as n from konu.listings where not is_demo and id like 'KN-%'"); expect(row!.n).toBe(0);
    expect(JSON.stringify((await getListings(db, ['KN-00001']))[0])).not.toMatch(/P0\d{8,}/);
  });
  it('are taken out by the next set-up, and real listings stay', async () => {
    await db.exec("update konu.listings set is_demo = false where id = 'KN-00002'"); await migrate(db);
    expect(await db.query("select id from konu.listings where id like 'KN-%'")).toEqual([{ id: 'KN-00002' }]);
  });
});
