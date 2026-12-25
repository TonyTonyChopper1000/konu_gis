import { expect, it } from 'vitest';
import { boundsForView, groupByBuilding, placePins } from '@/lib/map/pins';
import type { PointPin } from '@/lib/types';

const pin = (id: string, x: number, y: number, rank: number, buildingId: string | null = null): PointPin => ({ id, lng: x, lat: y, price: 1e7 + rank, rank, buildingId, isNew: false, type: 'flat' });
const flat = ([x, y]: [number, number]) => ({ x, y }); const size = { width: 1000, height: 800 };
it('turns the lower-ranked of two overlapping pins into a dot, and loses none', () => {
  const r = placePins(groupByBuilding([pin('a', 100, 100, 1), pin('b', 110, 105, 2), pin('c', 400, 300, 3)]), flat, size, 13);
  expect(r.pills.map((m) => m.key)).toEqual(['a', 'c']); expect(r.dots.map((m) => m.key)).toEqual(['b']);
});
it('always shows the hovered home as a pill', () => expect(placePins(groupByBuilding([pin('a', 100, 100, 1), pin('b', 110, 105, 2)]), flat, size, 13, new Set(['b'])).pills).toHaveLength(2));
it('groups units of one building and keeps the lowest price', () => { const [m] = groupByBuilding([pin('a', 1, 1, 2, 'T'), pin('b', 1, 1, 1, 'T')]); expect(m).toMatchObject({ key: 'T', price: 1e7 + 1, rank: 1 }); expect(m!.units).toHaveLength(2); });
it('works out the same box as Web Mercator', () => { const [w, s, e, n] = boundsForView({ lng: 78, lat: 17, zoom: 0 }, 512, 512); expect(e - w).toBeCloseTo(360); expect(n).toBeGreaterThan(17); expect(s).toBeLessThan(17); });
