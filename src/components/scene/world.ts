import * as THREE from 'three';
import type { LngLat } from '@/lib/types';
import { inRing } from '@/lib/geo';
import { seeded } from '@/lib/random';
import { centreOf, type SceneHome, type SceneSpec } from '@/lib/scene/spec';
import { Builder, inset, mergePlaced } from './geometry';
import { plotParts, towerParts, villaParts } from './buildings';
import { bladeGeometry, plant, scatter, type Species } from './foliage';
import { makeFacade, makeLeaves, makeRoom, makeSurfaces, type SurfaceName } from './textures';
import { addWind, waterFragment, waterVertex, NOISE } from './shaders';
import type { lightFor } from './sky';
import type { Sun } from '@/lib/scene/sun';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITY = {
  high: { textures: 512, cascades: 3, shadow: 2048, plants: 1, grass: 26000, dpr: 1.5, effects: true },
  medium: { textures: 512, cascades: 2, shadow: 1536, plants: 0.75, grass: 11000, dpr: 1.25, effects: true },
  low: { textures: 256, cascades: 1, shadow: 1024, plants: 0.4, grass: 0, dpr: 1, effects: false },
} as const;

export interface World {
  group: THREE.Group;
  /** Materials that receive cascaded shadows, each with a patch to run after the shadow code is added. */
  materials: { material: THREE.Material; patch?: () => void }[];
  update(time: number): void;
  setLight(sun: Sun, light: ReturnType<typeof lightFor>, sky: THREE.Texture): void;
  height(x: number, z: number): number;
  dispose(): void;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Seeded simplex-style value noise for the terrain, summed as fBm. */
function terrainNoise(seed: number) {
  const r = seeded(seed), g = Float32Array.from({ length: 4096 }, () => r.next() * 2 - 1);
  const n = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), at = (a: number, b: number) => g[((b & 63) << 6) | (a & 63)]!; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x: number, y: number) => { let s = 0, a = 0.5; for (let k = 0; k < 5; k++) { s += a * n(x, y); x = x * 2.03 + 11; y = y * 2.03 + 7; a *= 0.5; } return s; };
}

export function buildWorld(spec: SceneSpec, quality: Quality): World {
  const q = QUALITY[quality], group = new THREE.Group(), time = { value: 0 }, trash: { dispose(): void }[] = [], materials: World['materials'] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const surfaces = makeSurfaces(q.textures); for (const s of Object.values(surfaces)) { keep(s.map); keep(s.normalMap); keep(s.roughnessMap); }
  const mats = new Map<string, THREE.Material>();
  const lit = <T extends THREE.Material>(name: string, m: T, patch?: () => void) => { keep(m); mats.set(name, m); materials.push({ material: m, patch }); return m; };
  const textured = (name: SurfaceName, extra: THREE.MeshStandardMaterialParameters = {}, as: string = name) => lit(as, new THREE.MeshStandardMaterial({ ...surfaces[name], roughness: 1, metalness: 0, ...extra }));
  const plain = (name: string, color: string, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => lit(name, new THREE.MeshStandardMaterial({ color, roughness, ...extra }));

  textured('plaster'); textured('stone'); textured('wood'); textured('concrete'); textured('asphalt'); textured('paving'); textured('tile'); textured('grass'); textured('soil');
  textured('plaster', { color: '#8fb0c9' }, 'brick'); textured('plaster', { color: '#dde4ea' }, 'trim');
  plain('frame', '#35312d', 0.45, { metalness: 0.4 }); plain('metal', '#4a4743', 0.4, { metalness: 0.75 }); plain('door', '#24425c', 0.48); plain('tank', '#2b2c2e', 0.6); plain('plant', '#3f5a2a', 0.9); plain('tyre', '#1f1e1e', 0.9);
  plain('marker', '#e8433f', 0.6); plain('car', ['#8c9196', '#dfe6ec', '#e2dfd8', '#2f4350'][spec.seed % 4]!, 0.28, { metalness: 0.55 }); plain('court', '#3f6f86', 0.85); plain('court2', '#5b7fb0', 0.85); plain('line', '#e9e4d6', 0.7);
  plain('glass', '#2b383d', 0.07, { metalness: 0.25 }); const glassLit = plain('glassLit', '#2b383d', 0.09, { metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 0, emissiveMap: keep(makeRoom()) });
  lit('rail', new THREE.MeshStandardMaterial({ color: '#cfe0e0', roughness: 0.08, transparent: true, opacity: 0.28 }));
  const lamp = plain('lamp', '#fff2dc', 0.4, { emissive: '#ffcf94', emissiveIntensity: 0 }), beacon = plain('beacon', '#7a1b18', 0.4, { emissive: '#ff2a1c', emissiveIntensity: 0 });
  const home = makeFacade('home', spec.seed + 5), work = makeFacade('office', spec.seed + 9);
  const facades = [['facade', home], ['office', work]].map(([n, f]) => { const t = f as typeof home; keep(t.map); keep(t.emissiveMap); keep(t.roughnessMap); return lit(n as string, new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissiveMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: 0.05, emissive: '#ffffff', emissiveIntensity: 0 })); });

  // Everything that stands still is baked into one mesh per material, plus one mesh that only casts shadows,
  // so the number of draw calls does not grow with the number of homes.
  type Placed = { g: THREE.BufferGeometry; m?: THREE.Matrix4; tint?: THREE.Color };
  const still = new Map<string, Placed[]>(), FLAT = ['grass', 'asphalt', 'paving', 'soil', 'rail', 'line', 'court', 'court2', 'marker'];
  const put = (name: string, x: Placed) => { const l = still.get(name); if (l) l.push(x); else still.set(name, [x]); };
  const add = (geo: Map<string, THREE.BufferGeometry>, at?: { m: THREE.Matrix4; tint?: THREE.Color }[]) => { for (const [name, g] of geo) { if (at) for (const a of at) put(name, { g, ...a }); else put(name, { g }); } };
  const bake = () => {
    const casters: Placed[] = [];
    for (const [name, list] of still) {
      const material = mats.get(name); if (!material) throw new Error(`no material called ${name}`);
      const tinted = name === 'plaster' || name === 'car'; if (tinted) (material as THREE.MeshStandardMaterial).vertexColors = true;
      const mesh = new THREE.Mesh(keep(mergePlaced(list, { surface: true, tint: tinted })), material); mesh.receiveShadow = true; group.add(mesh);
      if (!FLAT.includes(name)) casters.push(...list.filter((x) => x.g.userData.noShadow !== true));
    }
    if (casters.length) { const m = new THREE.Mesh(keep(mergePlaced(casters, {})), keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))); m.castShadow = true; m.renderOrder = -1; group.add(m); }
    for (const l of still.values()) for (const x of l) x.g.dispose();
  };

  // ---- ground --------------------------------------------------------------------------------
  const noise = terrainNoise(spec.seed), [cx, cy] = centreOf(spec.boundary), reach = Math.max(...spec.boundary.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const flatPart = (x: number, z: number) => Math.min(smooth(reach * 0.95, reach + 130, Math.hypot(x - cx, z + cy)), spec.lake ? smooth(spec.lake.r, spec.lake.r + 60, Math.hypot(x - spec.lake.x, z + spec.lake.y)) : 1);
  const height = (x: number, z: number) => { const f = flatPart(x, z); let y = -0.09 + (noise(x * 0.008 + 5, z * 0.008 + 9) * 17 + 2.5) * f; if (spec.lake) { const d = Math.hypot(x - spec.lake.x, z + spec.lake.y); y -= 1.3 * (1 - smooth(spec.lake.r - 6, spec.lake.r + 5, d)); } return y; };
  {
    const g = keep(new THREE.PlaneGeometry(1700, 1700, 170, 170)); g.rotateX(-Math.PI / 2); g.translate(cx, 0, -cy);
    const p = g.attributes.position!, uv = g.attributes.uv!, col = new Float32Array(p.count * 3), a = new THREE.Color('#ffffff'), b = new THREE.Color(1.08, 1.0, 0.86), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); uv.setXY(i, x, -z); const n = noise(x * 0.021 + 40, z * 0.021) * 1.2 + 0.4; c.copy(a).lerp(b, Math.min(1, Math.max(0, n))); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, lit('terrain', new THREE.MeshStandardMaterial({ ...surfaces.grass, roughness: 1, vertexColors: true }))); m.receiveShadow = true; group.add(m);
  }
  const b = new Builder(), towers = spec.towers.length > 0;
  if (spec.kind !== 'farm') {
    b.flat(towers ? 'paving' : 'grass', spec.boundary, 0);
    const wall = inset(spec.boundary, -0.4); // compound wall, open where a road passes through
    const gate = (p: LngLat) => spec.roads.some((r) => r.path.some((q, i) => { const o = r.path[i - 1]; if (!o) return false; const dx = q[0] - o[0], dy = q[1] - o[1], l = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((p[0] - o[0]) * dx + (p[1] - o[1]) * dy) / l)); return Math.hypot(p[0] - o[0] - dx * t, p[1] - o[1] - dy * t) < r.width / 2 + 2; }));
    wall.forEach((p, i) => { const e = wall[(i + 1) % wall.length]!, len = Math.hypot(e[0] - p[0], e[1] - p[1]), n = Math.max(1, Math.round(len / 3.2)), ang = Math.atan2(e[1] - p[1], e[0] - p[0]); for (let k = 0; k < n; k++) { const m: LngLat = [p[0] + ((e[0] - p[0]) * (k + 0.5)) / n, p[1] + ((e[1] - p[1]) * (k + 0.5)) / n]; if (gate(m)) continue; b.at(m[0], 0, -m[1], ang, () => { b.box('plaster', -len / n / 2, 0, -0.1, len / n, 1.9, 0.2); b.box('stone', -len / n / 2, 0, -0.19, 0.36, 2.15, 0.38); b.box('trim', -len / n / 2, 1.9, -0.16, len / n, 0.07, 0.32); }); } });
  }
  for (const r of spec.roads) {
    const farm = spec.kind === 'farm' && r.width < 4; b.ribbon(farm ? 'soil' : 'asphalt', r.path, r.width / 2, 0.05);
    if (!farm && r.path.length === 2) { for (const s of [-1, 1]) { b.ribbon('concrete', r.path, 0.13, 0.17, s * (r.width / 2 + 0.1)); if (!towers) b.ribbon('paving', r.path, 0.55, 0.12, s * (r.width / 2 + 0.78)); } }
    if (!farm && r.width >= 7) for (let i = 1; i < r.path.length; i++) { const a = r.path[i - 1]!, e = r.path[i]!, len = Math.hypot(e[0] - a[0], e[1] - a[1]); for (let d = 2; d < len - 2; d += 6) b.ribbon('line', [d, Math.min(len, d + 2.4)].map((k): LngLat => [a[0] + ((e[0] - a[0]) * k) / len, a[1] + ((e[1] - a[1]) * k) / len]), 0.06, 0.08); }
  }
  spec.lawns.forEach((r) => { b.flat('grass', r, towers ? 0.1 : 0.03); if (towers) b.prism('concrete', inset(r, -0.25), 0, 0.08, 'concrete'); });
  spec.courts.forEach((r, i) => { b.flat(i % 2 ? 'court2' : 'court', r, 0.1); const o = inset(r, 0.5); b.ribbon('line', [...o, o[0]!], 0.05, 0.13); });
  spec.pools.forEach((r) => { const o = inset(r, -1.4), rim = inset(r, -0.18); b.flat('tile', o, 0.07); b.ribbon('stone', [...rim, rim[0]!], 0.22, 0.2); const c = centreOf(r); if (!towers || spec.kind !== 'project') for (let k = 0; k < 4; k++) b.at(c[0] - 6 + k * 3.4, 0.1, -(Math.min(...r.map((p) => p[1])) - 1.2), 0.1, () => { b.box('wood', 0, 0.25, 0, 0.7, 0.07, 1.7); b.box('trim', 0.03, 0.32, 0.05, 0.64, 0.06, 1.6); b.box('wood', 0.05, 0, 0.1, 0.06, 0.25, 0.06); b.box('wood', 0.6, 0, 1.5, 0.06, 0.25, 0.06); }); });
  spec.crops.forEach((r) => b.flat('soil', r, 0.02));
  add(b.build());

  // ---- buildings -------------------------------------------------------------------------------
  if (towers) add(towerParts(spec.towers, home.metres));
  const place = (h: SceneHome) => new THREE.Matrix4().makeRotationY(h.rot * (Math.PI / 2)).setPosition(h.x, 0, -h.y);
  const TINT = ['#ffffff', '#eef4f9', '#e6ecf1', '#dcebf6'].map((c) => new THREE.Color(c));
  const built = spec.homes.filter((h) => h.built);
  for (const v of new Set(built.map((h) => `${h.variant}:${h.floors}`))) { const [variant, floors] = v.split(':').map(Number) as [number, number]; add(villaParts(variant, floors), built.filter((h) => h.variant === variant && h.floors === floors).map((h) => ({ m: place(h).multiply(new THREE.Matrix4().makeTranslation(0, 0, -2.2)), tint: TINT[h.tint] }))); }
  if (spec.kind !== 'farm') { add(plotParts(true), built.map((h) => ({ m: place(h), tint: TINT[h.tint] }))); add(plotParts(false), spec.homes.filter((h) => !h.built).map((h) => ({ m: place(h) }))); }

  // The city beyond the site: plain blocks, only for depth.
  const r = seeded(spec.seed * 7 + 1);
  if (spec.kind !== 'farm') { const c = new Builder(); for (let k = 0; k < 90; k++) { const a = r.range(0, 6.28), d = reach + r.range(120, 640), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (spec.lake && Math.hypot(x - spec.lake.x, y - spec.lake.y) < spec.lake.r + 50) continue; const w = r.range(14, 30), e = r.range(12, 24), h0 = height(x, -y) - 3; c.prism('facade', [[x - w / 2, y - e / 2], [x + w / 2, y - e / 2], [x + w / 2, y + e / 2], [x - w / 2, y + e / 2]], h0, h0 + 3 + r.int(3, r.chance(0.3) ? 24 : 9) * 3.3, 'concrete', home.metres); } add(c.build()); }

  // ---- street lights ---------------------------------------------------------------------------
  const lamps: LngLat[] = [];
  for (const road of spec.roads) { if (spec.kind === 'farm') break; let carry = 8; for (let i = 1; i < road.path.length; i++) { const a = road.path[i - 1]!, e = road.path[i]!, len = Math.hypot(e[0] - a[0], e[1] - a[1]), nx = -(e[1] - a[1]) / len, ny = (e[0] - a[0]) / len; for (let d = carry; d < len; d += 26) { const s = Math.round(d / 26) % 2 ? 1 : -1, o = (road.width / 2 + 0.5) * s; lamps.push([a[0] + ((e[0] - a[0]) * d) / len + nx * o, a[1] + ((e[1] - a[1]) * d) / len + ny * o]); } carry = 26 - ((len - carry) % 26); } }
  const near = (p: LngLat) => spec.homes.some((h) => h.built && Math.abs(h.x - p[0]) < 5.2 && Math.abs(h.y - p[1]) < 10.6);
  const inTower = (p: LngLat, pad: number) => spec.towers.some((t) => t.blocks.some((k) => inRing(p, inset(k, -pad))));
  const lampAt = lamps.filter((p) => !inTower(p, 1));
  if (lampAt.length) { const l = new Builder(); l.box('metal', -0.06, 0, -0.06, 0.12, 5.4, 0.12); l.box('metal', -0.05, 5.3, -0.05, 0.1, 0.08, 1.2); l.box('lamp', -0.1, 5.2, 0.6, 0.2, 0.09, 0.55); l.box('concrete', -0.2, 0, -0.2, 0.4, 0.3, 0.4); add(l.build(), lampAt.map(([x, y]) => ({ m: new THREE.Matrix4().makeRotationY(r.range(0, 6.28)).setPosition(x, 0, -y) }))); }
  const focusHome = spec.homes.find((h) => h.id === spec.focus), focusTower = spec.towers.find((t) => t.id === spec.focus), focus: LngLat = focusHome ? [focusHome.x, focusHome.y] : centreOf(focusTower!.blocks.flat());
  const glow = (lampAt.length ? [...lampAt].sort((a, e) => Math.hypot(a[0] - focus[0], a[1] - focus[1]) - Math.hypot(e[0] - focus[0], e[1] - focus[1])).slice(0, 3) : []).map(([x, y]) => { const p = new THREE.PointLight('#ffc48a', 0, 26, 1.8); p.position.set(x, 4.9, -y); group.add(p); return p; });
  if (focusHome?.built) { const p = new THREE.PointLight('#ffb878', 0, 16, 1.9), v = new THREE.Vector3(-1, 3.1, 5).applyMatrix4(place(focusHome)); p.position.copy(v); group.add(p); glow.push(p); }

  // ---- planting --------------------------------------------------------------------------------
  const onRoad = (p: LngLat, pad: number) => spec.roads.some((d) => d.path.some((e, i) => { const o = d.path[i - 1]; if (!o) return false; const dx = e[0] - o[0], dy = e[1] - o[1], t = Math.max(0, Math.min(1, ((p[0] - o[0]) * dx + (p[1] - o[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - o[0] - dx * t, p[1] - o[1] - dy * t) < d.width / 2 + pad; }));
  const wet = (p: LngLat, pad: number) => spec.pools.some((k) => inRing(p, inset(k, -pad))) || (spec.lake ? Math.hypot(p[0] - spec.lake.x, p[1] - spec.lake.y) < spec.lake.r + pad : false);
  const crowded = (p: LngLat) => onRoad(p, 1.3) || wet(p, 2.6) || near(p) || inTower(p, 3.4) || spec.courts.some((k) => inRing(p, k)) || spec.crops.some((k) => inRing(p, k));
  const trees: { s: Species; p: LngLat; k: number }[] = [], tree = (s: Species, p: LngLat, k = r.range(0.78, 1.18)) => trees.push({ s, p, k });
  if (!towers && spec.kind !== 'farm') {
    for (const h of spec.homes) { if (!h.built) continue; const back = h.rot === 0 ? 1 : -1; const front = h.id !== spec.focus && r.chance(0.45); if (r.chance(0.85)) tree(r.pick(['neem', 'gulmohar', 'neem', 'palm']), front ? [h.x + 6.3 * back, h.y - back * 7.4] : [h.x + r.range(-5, 5), h.y + back * 9], r.range(0.5, 0.74)); if (r.chance(0.75)) tree('bougainvillea', [h.x + 6.6 * back, h.y - back * 8.3], r.range(0.75, 1)); for (let k = 0; k < 4; k++) tree('shrub', [h.x + (3.9 + k * 0.85) * back, h.y - back * 8.9], r.range(0.7, 1.1)); }
    for (let y = -56; y < 58; y += 11) for (const s of [-1, 1]) if (!onRoad([s * 6.1, y], 0.2) ) tree('palm', [s * 6.1, y], r.range(0.78, 0.98));
    for (const k of spec.pools) { const [px, py] = centreOf(k); for (const [dx, dy, s] of [[-12.6, -5, 'palm'], [-12.6, 5, 'palm'], [12.8, 5, 'palm'], [12.8, -5, 'palm'], [-18, 3, 'gulmohar'], [18, 2, 'neem']] as const) tree(s, [px + dx, py + dy], r.range(0.72, 0.9)); for (let i = 0; i < 12; i++) tree('shrub', [px - 11 + i * 2, py + 6.6], r.range(0.8, 1.2)); }
  }
  if (towers) for (const p of scatter(r, Math.round(reach * 0.95 * q.plants), 6, () => { const [w, e] = [Math.min(...spec.boundary.map((k) => k[0])), Math.max(...spec.boundary.map((k) => k[0]))], [s, n] = [Math.min(...spec.boundary.map((k) => k[1])), Math.max(...spec.boundary.map((k) => k[1]))], k: LngLat = [r.range(w, e), r.range(s, n)]; return inRing(k, inset(spec.boundary, 2.5)) && !crowded(k) ? k : null; })) tree(r.pick(['neem', 'gulmohar', 'palm', 'neem', 'bougainvillea']), p, r.range(0.7, 1.05));
  if (spec.kind === 'farm') { for (let k = 0; k < 9; k++) tree('palm', [-59 + r.range(-1, 1), -36 + k * 9], r.range(0.85, 1.1)); for (const [x, y] of [[-36, 38], [-56, 40], [-34, 22], [66, 0], [64, 38]] as const) tree(r.pick(['neem', 'gulmohar']), [x, y], r.range(0.8, 1.1)); }
  for (const p of scatter(r, Math.round(330 * q.plants), 7, () => { const a = r.range(0, 6.28), d = reach + 6 + r.next() ** 1.7 * 420, k: LngLat = [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; return crowded(k) || inRing(k, inset(spec.boundary, -4)) ? null : k; })) tree(r.pick(['neem', 'neem', 'gulmohar', 'palm']), p, r.range(0.75, 1.3));

  const LEAF: Record<Species, { tex: THREE.Texture; wind: number }> = {
    neem: { tex: makeLeaves('leaf', ['#4b6b27', '#5a7d2f', '#3d5a22', '#6c8a3a'], 1), wind: 0.05 }, gulmohar: { tex: makeLeaves('bloom', ['#5b7f33', '#eef3f6', '#dfeaf2', '#6b8c3b', '#4d7030', '#5f8638'], 2), wind: 0.05 },
    palm: { tex: makeLeaves('frond', ['#587a31', '#6b8c3a', '#4c6c2b'], 3), wind: 0.07 }, bougainvillea: { tex: makeLeaves('bloom', ['#c2246f', '#d63f86', '#a81d5e', '#4f7030', '#5e8038'], 4), wind: 0.03 }, shrub: { tex: makeLeaves('leaf', ['#4a6a2a', '#5d7f35', '#3f5c25'], 5), wind: 0.03 },
  };
  const steady = (m: THREE.Material) => { const f = m.onBeforeCompile; m.onBeforeCompile = (s, g) => { f.call(m, s, g); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; };
  textured('soil', { color: '#8a7868' }, 'bark');
  for (const s of Object.keys(LEAF) as Species[]) {
    const all = trees.filter((t) => t.s === s); if (!all.length) { LEAF[s].tex.dispose(); continue; }
    keep(LEAF[s].tex);
    const m = new THREE.MeshStandardMaterial({ map: LEAF[s].tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, envMapIntensity: 0.75 });
    lit(`leaf-${s}`, m, () => { steady(m); addWind(m, time, LEAF[s].wind, 0.22); });
    for (const lod of [0, 1, 2] as const) {
      const set = all.filter((t) => { const d = Math.hypot(t.p[0] - focus[0], t.p[1] - focus[1]); return (d < (quality === 'high' ? 42 : 26) ? 0 : d < 150 ? 1 : 2) === lod; }); if (!set.length) continue;
      const g = plant(s, lod, 11 + lod), mx = set.map((t) => new THREE.Matrix4().compose(new THREE.Vector3(t.p[0], Math.max(-0.05, height(t.p[0], -t.p[1])), -t.p[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.range(0, 6.28)), new THREE.Vector3(t.k, t.k * r.range(0.92, 1.1), t.k)));
      if (g.wood) { g.wood.userData.noShadow = lod === 2; for (const x of mx) put('bark', { g: g.wood, m: x }); }
      if (g.leaf) { const im = keep(new THREE.InstancedMesh(keep(g.leaf), m, set.length)); mx.forEach((x, i) => { im.setMatrixAt(i, x); { const v = r.range(0.8, 1.12); im.setColorAt(i, new THREE.Color(v * r.range(0.95, 1.08), v, v * 0.94)); } }); im.castShadow = lod < 2; im.receiveShadow = lod < 2; im.computeBoundingSphere(); group.add(im); }
    }
  }
  bake();
  if (spec.crops.length) { // rows of low plants
    const g = keep(plant('shrub', 1, 77).leaf), pts: LngLat[] = []; for (const c of spec.crops) { const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]); for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y += 1.7 / q.plants) for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.05 / q.plants) pts.push([x + r.range(-0.15, 0.15), y]); }
    const m = mats.get('leaf-shrub') ?? lit('leaf-shrub', new THREE.MeshStandardMaterial({ map: keep(makeLeaves('leaf', ['#4a6a2a', '#6d8f3d', '#58792f'], 5)), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }));
    const im = keep(new THREE.InstancedMesh(g, m, pts.length)); pts.forEach(([x, y], i) => im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(r.range(0, 6.28)).scale(new THREE.Vector3().setScalar(r.range(0.5, 0.8))).setPosition(x, 0, -y))); im.castShadow = quality === 'high'; im.receiveShadow = true; group.add(im);
  }
  if (q.grass) { // real blades around the chosen home only
    const spots: LngLat[] = []; const R = 34; for (let i = 0; i < q.grass * 3 && spots.length < q.grass; i++) { const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * R, p: LngLat = [focus[0] + Math.cos(a) * d, focus[1] + Math.sin(a) * d]; const home = spec.homes.find((h) => h.built && Math.abs(h.x - p[0]) < 8 && Math.abs(h.y - p[1]) < 10); if (onRoad(p, 1.5) || wet(p, 1.6) || inTower(p, 0.5) || spec.crops.some((k) => inRing(p, k))) continue; if (towers && !spec.lawns.some((k) => inRing(p, k))) continue; if (home) { const f = home.rot === 0 ? 1 : -1, lx = (p[0] - home.x) * f, lz = -(p[1] - home.y) * f; if (spec.kind !== 'farm' && ((Math.abs(lx) < 5.2 && lz < 4.3) || (lx > -5.6 && lx < 0.7 && lz > 2) || (lx > 1.3 && lx < 3.3 && lz > 2) || Math.abs(lx) > 7.7 || Math.abs(lz) > 9.6)) continue; if (spec.kind === 'farm' && Math.abs(lx) < 5.4 && Math.abs(lz + 2) < 6.6) continue; } spots.push(p); }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }); lit('blade', m, () => { steady(m); addWind(m, time, 0.12, 4); });
    if (spots.length) { const im = keep(new THREE.InstancedMesh(keep(bladeGeometry()), m, spots.length)); spots.forEach(([x, y], i) => { im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(r.range(0, 6.28)).scale(new THREE.Vector3().setScalar(r.range(0.7, 1.25))).setPosition(x, towers ? 0.1 : 0.02, -y)); const v = r.range(0.75, 1.2); im.setColorAt(i, new THREE.Color(v * r.range(0.95, 1.3), v, v)); }); im.receiveShadow = true; group.add(im); }
  }

  // ---- water -----------------------------------------------------------------------------------
  const waters: THREE.ShaderMaterial[] = [];
  const water = (g: THREE.BufferGeometry, pool: boolean, y: number) => {
    const m = keep(new THREE.ShaderMaterial({ vertexShader: waterVertex.replace('#include <shadowmap_pars_vertex>', ''), fragmentShader: waterFragment, uniforms: { uTime: time, uAmp: { value: pool ? 0.16 : 0.9 }, uPool: { value: pool ? 1 : 0 }, uDay: { value: 1 }, uNightGlow: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uDeep: { value: new THREE.Color(pool ? '#1d7f94' : '#1c3b38') }, uShallow: { value: new THREE.Color(pool ? '#63bcc4' : '#51644c') }, uFog: { value: new THREE.Color() }, uFogDensity: { value: 0 }, uSky: { value: null } } }));
    waters.push(m); const mesh = new THREE.Mesh(keep(g), m); mesh.position.y = y; group.add(mesh);
  };
  const grid = (nx: number, ny: number, f: (u: number, v: number) => [number, number, number]) => { const p: number[] = [], e: number[] = [], uv: number[] = [], i: number[] = []; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const [a, c, d] = f(x / nx, y / ny); p.push(a, 0, c); e.push(d); uv.push(x / nx, y / ny); if (x && y) { const k = y * (nx + 1) + x; i.push(k, k - nx - 2, k - 1, k, k - nx - 1, k - nx - 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(e, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(i); g.computeBoundingSphere(); return g; };
  for (const p of spec.pools) { const [a, c, d, e] = p as [LngLat, LngLat, LngLat, LngLat]; const w = Math.hypot(c[0] - a[0], c[1] - a[1]), h = Math.hypot(e[0] - a[0], e[1] - a[1]), half = Math.min(w, h) / 2; const g = grid(Math.min(40, Math.ceil(w * 1.6)), Math.min(30, Math.ceil(h * 1.6)), (u, v) => { const x = (a[0] * (1 - u) + c[0] * u) * (1 - v) + (e[0] * (1 - u) + d[0] * u) * v, y = (a[1] * (1 - u) + c[1] * u) * (1 - v) + (e[1] * (1 - u) + d[1] * u) * v; return [x, -y, Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h) / half]; }); water(g, true, 0.13); }
  if (spec.lake) { const l = spec.lake; water(grid(72, 22, (u, v) => { const a = u * Math.PI * 2, R = l.r + 5 + Math.sin(a * 3 + 1) * 4 + Math.sin(a * 5) * 2; return [l.x + Math.cos(a) * R * v, -l.y + Math.sin(a) * R * v, 1 - v]; }), false, -0.55); }
  for (const w of waters) w.side = THREE.DoubleSide;

  // ---- dust, petals, fireflies -------------------------------------------------------------------
  let motes: THREE.ShaderMaterial | null = null;
  if (q.effects) {
    const N = 900, g = keep(new THREE.BufferGeometry()), p = new Float32Array(N * 3), s = new Float32Array(N); for (let i = 0; i < N; i++) { p.set([focus[0] + r.range(-26, 26), r.range(0.2, 8), -focus[1] + r.range(-26, 26)], i * 3); s[i] = r.next(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
    motes = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms: { uTime: time, uDust: { value: 0 }, uFly: { value: 0 }, uPetal: { value: 1 } },
      vertexShader: `uniform float uTime,uDust,uFly,uPetal; attribute float aSeed; varying float vA; varying float vK; void main(){ vec3 p=position; float s=aSeed*6.283; vK=aSeed<.12?1.:0.; float fall=vK*(1.-uFly); p.y=mix(p.y+sin(uTime*.4+s*7.)*.4, mod(p.y-uTime*(.35+aSeed),7.)+.1, fall); p.x+=sin(uTime*.5+s*5.)*.8; p.z+=cos(uTime*.37+s*9.)*.8; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float near=smoothstep(.5,3.,-m.z); float fly=uFly*step(.8,aSeed)*pow(.5+.5*sin(uTime*1.7+s*21.),4.); vA=near*(vK*uPetal*(1.-uFly)*.85+(1.-vK)*uDust*.22+fly); gl_PointSize=clamp((vK>.5?46.:fly>.0?30.:15.)/max(-m.z,.5)*2.,1.,14.); }`,
      fragmentShader: `uniform float uFly; varying float vA; varying float vK; void main(){ vec2 q=gl_PointCoord-.5; float d=length(vK>.5&&uFly<.5?q*vec2(1.,1.9):q); float a=smoothstep(.5,.15,d)*vA; if(a<.01) discard; vec3 c=mix(vK>.5?vec3(.94,.95,1.):vec3(1.,.86,.66),vec3(2.4,2.7,.7),uFly); gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
    const pts = new THREE.Points(g, motes); pts.frustumCulled = false; group.add(pts);
  }
  void NOISE;

  return {
    group, materials, height,
    update(t) { time.value = t; },
    setLight(sun, l, sky) {
      const n = smooth(0.35, 1, l.night), dim = smooth(0.2, 0.75, l.night);
      glassLit.emissiveIntensity = dim * 1.5; lamp.emissiveIntensity = dim * 9; beacon.emissiveIntensity = dim * 6; for (const f of facades) f.emissiveIntensity = dim * 1.5; for (const g of glow) g.intensity = dim * 34;
      for (const w of waters) { const u = w.uniforms; u.uSun!.value.set(...sun.dir); u.uSunColor!.value.copy(l.sun).multiplyScalar(Math.min(1, l.sunPower / 3)); u.uDay!.value = 0.05 + l.day * 0.95; u.uNightGlow!.value = dim * 0.55; u.uFog!.value.copy(l.fog); u.uFogDensity!.value = 0.0011; u.uSky!.value = sky; }
      if (motes) { motes.uniforms.uDust!.value = l.day * (1 - smooth(18, 35, sun.altitude)); motes.uniforms.uFly!.value = n; }
    },
    dispose() { group.clear(); for (const t of trash) t.dispose(); },
  };
}
