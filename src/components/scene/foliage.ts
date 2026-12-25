import * as THREE from 'three';
import { seeded, type Random } from '@/lib/random';
import type { LngLat } from '@/lib/types';

export type Species = 'neem' | 'gulmohar' | 'palm' | 'bougainvillea' | 'shrub';
export interface PlantParts { wood: THREE.BufferGeometry | null; leaf: THREE.BufferGeometry; height: number }

class Mesh {
  p: number[] = []; n: number[] = []; u: number[] = []; i: number[] = [];
  /** A leaf card. Normals point away from the crown centre, so the crown shades as one soft volume. */
  card(at: THREE.Vector3, size: number, centre: THREE.Vector3, r: Random) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-1.1, 1.1), r.range(0, 6.28), r.range(-0.8, 0.8))), b = this.p.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const v = new THREE.Vector3(x * size, y * size, 0).applyQuaternion(q).add(at); const n = v.clone().sub(centre).normalize(); n.y += 0.35; n.normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.u.push((x + 1) / 2, (y + 1) / 2);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number) {
    const d = b.clone().sub(a), len = d.length(); d.normalize(); const s = new THREE.Vector3(1, 0, 0).cross(d).lengthSq() < 0.01 ? new THREE.Vector3(0, 0, 1).cross(d) : new THREE.Vector3(1, 0, 0).cross(d); s.normalize(); const t = d.clone().cross(s), base = this.p.length / 3;
    for (let k = 0; k <= sides; k++) { const g = (k / sides) * 6.28318, n = s.clone().multiplyScalar(Math.cos(g)).addScaledVector(t, Math.sin(g)); for (const [c, r, v] of [[a, r0, 0], [b, r1, len]] as const) { this.p.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); this.n.push(n.x, n.y, n.z); this.u.push((k / sides) * 0.9, v); } if (k < sides) { const o = base + k * 2; this.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/** lod 0 near, 1 middle, 2 a pair of crossed cards for the distance. */
export function plant(kind: Species, lod: 0 | 1 | 2, seed: number): PlantParts {
  const r = seeded(seed), wood = new Mesh(), leaf = new Mesh(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (kind === 'shrub' || kind === 'bougainvillea') {
    const big = kind === 'bougainvillea', n = [big ? 46 : 26, 14, 5][lod]!, c = V(0, big ? 0.9 : 0.4, 0);
    for (let k = 0; k < n; k++) { const a = r.range(0, 6.28), e = r.range(0.05, 1), d = Math.sqrt(r.next()); leaf.card(V(Math.cos(a) * d * (big ? 1.2 : 0.6), (big ? 1.9 : 0.85) * e, Math.sin(a) * d * (big ? 0.9 : 0.6)), (big ? 0.42 : 0.3) * [1, 1.35, 2][lod]!, c, r); }
    return { wood: null, leaf: leaf.done(), height: big ? 2.2 : 1 };
  }
  if (kind === 'palm') {
    const H = 8.5; let a = V(0, 0, 0);
    for (let k = 1; k <= [6, 3, 1][lod]!; k++) { const f = k / [6, 3, 1][lod]!, b = V(Math.sin(f * 1.4) * 0.7, H * f, 0); wood.tube(a, b, 0.2 - 0.05 * (f - 1 / 6), 0.2 - 0.06 * f, [8, 5, 4][lod]!); a = b; }
    const n = [24, 16, 8][lod]!;
    for (let k = 0; k < n; k++) { // each frond is a bent strip
      const g = (k / n) * 6.28 * 2.4, lift = r.range(0.1, 0.95), w = 0.46, L = 3.4, m = lod === 0 ? 5 : 3, side = V(-Math.sin(g), 0, Math.cos(g)), base = leaf.p.length / 3;
      for (let j = 0; j <= m; j++) { const t = j / m, x = L * t * (0.75 + 0.25 * (1 - lift)), y = L * (lift * t - 0.85 * t * t), c = a.clone().add(V(Math.cos(g) * x, y, Math.sin(g) * x)); for (const s of [-1, 1]) { const q = c.clone().addScaledVector(side, s * w); q.y -= 0.16; leaf.p.push(q.x, q.y, q.z); leaf.n.push(Math.cos(g) * 0.3 + side.x * s * 0.3, 0.9, Math.sin(g) * 0.3 + side.z * s * 0.3); leaf.u.push((s + 1) / 2, 1 - t); } if (j) { const o = base + j * 2; leaf.i.push(o - 2, o - 1, o, o, o - 1, o + 1); } }
    }
    return { wood: wood.done(), leaf: leaf.done(), height: H + 1 };
  }
  const flat = kind === 'gulmohar', H = flat ? 7.2 : 8.4, fork = flat ? 2.4 : 2.8, R = flat ? 4.3 : 3.1, crown = V(0, flat ? 5.6 : 5.9, 0), tips: THREE.Vector3[] = [];
  wood.tube(V(0, -0.2, 0), V(0.12, fork, 0.05), 0.27, 0.19, [9, 6, 4][lod]!);
  const limbs = [7, 5, 0][lod]!;
  for (let k = 0; k < limbs; k++) { const g = (k / limbs) * 6.28 + r.range(-0.3, 0.3), e = V(Math.cos(g) * R * 0.55, r.range(flat ? 4.6 : 4.4, flat ? 5.4 : 6.6), Math.sin(g) * R * 0.55); wood.tube(V(0.12, fork - 0.1, 0.05), e, 0.13, 0.055, 5); tips.push(e); if (lod === 0) for (let j = 0; j < 2; j++) { const q = e.clone().add(V(r.range(-1.2, 1.2), r.range(0.2, 1.2), r.range(-1.2, 1.2))); wood.tube(e, q, 0.05, 0.02, 4); tips.push(q); } }
  const n = [250, 80, 12][lod]!, size = [0.62, 1.02, 2.5][lod]!;
  for (let k = 0; k < n; k++) {
    const g = r.range(0, 6.28), y = r.range(-1, 1), s = Math.sqrt(1 - y * y), d = Math.cbrt(r.range(0.3, 1)); let v = V(Math.cos(g) * s * R * d, y * (flat ? 1.25 : 2.45) * d, Math.sin(g) * s * R * d).add(crown);
    if (tips.length && r.chance(0.45)) v = tips[r.int(0, tips.length - 1)]!.clone().add(V(r.range(-1, 1), r.range(-0.4, 0.9), r.range(-1, 1)));
    if (v.y < 2.6) v.y = 2.6 + r.next();
    leaf.card(v, size * r.range(0.8, 1.2), crown, r);
  }
  return { wood: wood.done(), leaf: leaf.done(), height: H };
}

/** Poisson-disk style scatter: no two plants closer than `gap`. */
export function scatter(r: Random, count: number, gap: number, sample: () => LngLat | null, taken: LngLat[] = []): LngLat[] {
  const out: LngLat[] = [];
  for (let i = 0; i < count * 14 && out.length < count; i++) { const p = sample(); if (!p) continue; if ([...taken, ...out].every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= gap)) out.push(p); }
  return out;
}
export function bladeGeometry() {
  const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], c: number[] = [], i: number[] = [];
  for (let b = 0; b < 5; b++) { const a = b * 1.257 + 0.3, ox = Math.cos(a * 2.1) * 0.07, oz = Math.sin(a * 1.7) * 0.07, h = 0.13 + (b % 3) * 0.035, base = p.length / 3; for (const [w, y, l] of [[0.009, 0, 0], [0.007, 0.55, 0.018], [0.0008, 1, 0.06]] as const) for (const s of [-1, 1]) { p.push(ox + Math.cos(a) * w * s + Math.sin(a) * l, y * h, oz + Math.sin(a) * w * s + Math.cos(a) * l); n.push(0, 1, 0.15); const t = 0.55 + y * 0.6; c.push(0.22 * t, 0.33 * t, 0.085 * t); } i.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4, base + 4, base + 3, base + 5); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(i); return g;
}
