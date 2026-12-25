import type { LngLat, Project, PropertyType } from '../types';
import { seeded, hash } from '../random';

/** Everything a scene needs, in metres. x is east, y is north. The three.js world uses z = -y. */
export interface SceneHome {
  id: string; name: string; x: number; y: number; rot: number;           // rot in quarter turns; 0 faces south
  w: number; d: number; floors: number; variant: number; tint: number;
  plot: LngLat[]; price: number | null; areaSqyd: number; facing: string; available: boolean; built: boolean;
}
export interface SceneTower { id: string; name: string; blocks: LngLat[][]; height: number; floors: number; kind: 'tower' | 'club' | 'office' }
export interface SceneSpec {
  id: string; title: string; kind: 'villa' | 'tower' | 'plot' | 'farm' | 'office' | 'project';
  /** Plain statement of how far the picture can be trusted. */
  honesty: string;
  lat: number; lng: number; seed: number;
  boundary: LngLat[]; homes: SceneHome[]; towers: SceneTower[];
  roads: { path: LngLat[]; width: number }[];
  pools: LngLat[][]; lawns: LngLat[][]; courts: LngLat[][]; lake: { x: number; y: number; r: number } | null; crops: LngLat[][];
  focus: string;
}

const box = (x: number, y: number, w: number, h: number): LngLat[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const DEMO = 'Demo model. It shows a fictional community, not a real site.';

/** Two streets, four rows of plots, a park with a pool. */
function streets(seed: number, built: (i: number) => boolean, at: { price: number }): Pick<SceneSpec, 'homes' | 'roads' | 'pools' | 'lawns' | 'courts' | 'boundary'> {
  const r = seeded(seed);
  const homes: SceneHome[] = [];
  const rows = [{ y: 45, rot: 0 }, { y: 13, rot: 2 }, { y: -9, rot: 0 }, { y: -41, rot: 2 }];
  let n = 0;
  rows.forEach(({ y, rot }, row) => {
    for (let k = 0; k < 8; k++) {
      const x = (k < 4 ? -65 + k * 16.5 : 15.5 + (k - 4) * 16.5);
      if (row === 2 && k >= 5) continue;            // the park
      n++;
      homes.push({
        id: `H${n}`, name: `${built(n) ? 'Villa' : 'Plot'} ${n}`, x, y, rot, w: 9.6, d: 12, floors: 2, variant: r.int(0, 2), tint: r.int(0, 3),
        plot: box(x, y, 16, 20), price: Math.round((at.price * r.range(0.92, 1.1)) / 50_000) * 50_000, areaSqyd: Math.round((16 * 20) / 0.836), facing: rot === 0 ? 'South' : 'North', available: r.chance(0.6), built: built(n),
      });
    }
  });
  return {
    homes, boundary: box(0, 2, 166, 118),
    roads: [{ width: 9, path: [[0, -62], [0, 60]] }, { width: 7.5, path: [[-76, 29], [76, 29]] }, { width: 7.5, path: [[-76, -25], [76, -25]] }],
    pools: [box(58, -9, 20, 8.5)], lawns: [box(38, -9, 11, 17), box(75, -9, 8, 17)], courts: [],
  };
}

export function demoScene(type: PropertyType, o: { id: string; title: string; price: number; lat: number; lng: number; floors?: number | null; facing?: string | null }): SceneSpec {
  const seed = hash(o.id) % 9973;
  const base = { id: o.id, title: o.title, honesty: DEMO, lat: o.lat, lng: o.lng, seed, homes: [], towers: [], roads: [], pools: [], lawns: [], courts: [], crops: [], lake: null };
  if (type === 'villa' || type === 'house') {
    const s = streets(seed, () => true, { price: o.price });
    const want = o.facing?.startsWith('North') ? 2 : 0;
    const focus = s.homes.find((h) => h.rot === want && Math.abs(h.x) < 45 && h.y < 20)!;
    focus.price = o.price; focus.available = true; focus.name = 'This home';
    return { ...base, ...s, kind: 'villa', focus: focus.id, lake: { x: 175, y: 60, r: 62 } };
  }
  if (type === 'plot') {
    const s = streets(seed, (i) => i % 6 === 0, { price: o.price });
    const focus = s.homes.find((h) => !h.built && Math.abs(h.x) < 40 && h.y < 20)!;
    focus.price = o.price; focus.available = true; focus.name = 'This plot';
    return { ...base, ...s, kind: 'plot', focus: focus.id };
  }
  if (type === 'farmland') {
    const field = box(0, 0, 120, 84);
    return {
      ...base, kind: 'farm', boundary: field, focus: 'FARM', roads: [{ width: 5, path: [[-130, -52], [140, -52]] }, { width: 3.5, path: [[-44, -52], [-44, 20]] }],
      crops: [box(12, 18, 84, 40), box(26, -22, 58, 28)], lake: { x: 130, y: 70, r: 38 },
      homes: [{ id: 'FARM', name: 'This land', x: -46, y: 30, rot: 0, w: 9.6, d: 12, floors: 1, variant: 1, tint: 1, plot: field, price: o.price, areaSqyd: 12000, facing: o.facing ?? 'South', available: true, built: true }],
    };
  }
  const office = type === 'commercial';
  const floors = Math.max(6, Math.min(40, o.floors ?? 18));
  const make = (n: number, x: number, y: number, f: number): SceneTower => ({
    id: `T${n}`, name: office ? `Block ${n}` : `Tower ${n}`, floors: f, height: (f + 1) * 3.3, kind: office ? 'office' : 'tower',
    blocks: office ? [box(x, y, 44, 26)] : [box(x - 9, y - 8, 11, 12), box(x + 9, y - 8, 11, 12), box(x - 9, y + 8, 11, 12), box(x + 9, y + 8, 11, 12), box(x, y, 25, 8)],
  });
  return {
    ...base, kind: office ? 'office' : 'tower', focus: 'T1', boundary: box(0, 0, 150, 120),
    towers: office ? [make(1, -28, 12, Math.min(floors, 14)), make(2, 36, -14, Math.max(5, Math.min(floors, 14) - 4))] : [make(1, -40, 24, floors), make(2, 38, 26, floors), make(3, -38, -30, Math.max(6, floors - 4)), make(4, 42, -30, floors)],
    roads: [{ width: 7, path: [[-68, -54], [68, -54], [68, 52], [-68, 52], [-68, -54]] }, { width: 8, path: [[0, -90], [0, -54]] }],
    pools: office ? [] : [box(0, 2, 22, 10)], lawns: [box(0, 26, 24, 22), box(0, -24, 24, 20)], courts: [],
  };
}

/** A real project: simple blocks at the published positions and floor counts. Never a finished design. */
export function projectScene(p: Project): SceneSpec | null {
  if (!p.layout?.buildings.some((b) => b.height > 0)) return null; // no plan, or a plan without published floor counts
  const towers = p.layout.buildings.map((b): SceneTower => ({ id: b.id, name: b.name, blocks: b.blocks, height: b.height, floors: b.floors, kind: b.kind === 'club' ? 'club' : 'tower' }));
  return {
    id: p.id, title: p.name, kind: 'project', lat: p.lat, lng: p.lng, seed: hash(p.id) % 9973,
    honesty: "Illustrative. Tower positions are traced from the builder's published layout and heights come from the published floor count. Fronts, planting and surroundings are our own.",
    boundary: p.layout.boundary, homes: [], towers, roads: p.layout.roads.map((r) => ({ width: r.width * 0.8, path: r.path })),
    pools: p.layout.pools, lawns: p.layout.lawns, courts: p.layout.courts, lake: null, crops: [], focus: towers[0]!.id,
  };
}
export const centreOf = (pts: LngLat[]): LngLat => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
