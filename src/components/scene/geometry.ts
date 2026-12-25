import * as THREE from 'three';
import type { LngLat } from '@/lib/types';

/** Collects boxes and prisms into one geometry per material. UVs are in metres, so textures keep their real size. */
export class Builder {
  private parts = new Map<string, { p: number[]; n: number[]; u: number[]; i: number[] }>();
  private m = new THREE.Matrix4();
  private part(name: string) { let g = this.parts.get(name); if (!g) this.parts.set(name, (g = { p: [], n: [], u: [], i: [] })); return g; }
  /** Runs `fn` with everything moved and turned (radians about the vertical). */
  at(x: number, y: number, z: number, turn: number, fn: () => void) {
    const keep = this.m.clone(); this.m.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z)); fn(); this.m = keep;
  }
  quad(name: string, a: number[], b: number[], c: number[], d: number[], uv?: number[][]) {
    const g = this.part(name), base = g.p.length / 3, v = [a, b, c, d].map((q) => new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(this.m));
    const n = v[1]!.clone().sub(v[0]!).cross(v[3]!.clone().sub(v[0]!)).normalize();
    const w = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!), h = Math.hypot(d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!);
    const t = uv ?? [[a[0]! + a[2]!, a[1]!], [a[0]! + a[2]! + w, a[1]!], [a[0]! + a[2]! + w, a[1]! + h], [a[0]! + a[2]!, a[1]! + h]];
    v.forEach((q, k) => { g.p.push(q.x, q.y, q.z); g.n.push(n.x, n.y, n.z); g.u.push(t[k]![0]!, t[k]![1]!); });
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** Box by its minimum corner and size. */
  box(name: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const X = x + w, Y = y + h, Z = z + d;
    this.quad(name, [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]); this.quad(name, [X, y, z], [x, y, z], [x, Y, z], [X, Y, z]);
    this.quad(name, [X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z]); this.quad(name, [x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z]);
    this.quad(name, [x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z], [[x, -Z], [X, -Z], [X, -z], [x, -z]]);
    this.quad(name, [x, y, z], [X, y, z], [X, y, Z], [x, y, Z], [[x, z], [X, z], [X, Z], [x, Z]]);
  }
  /** Vertical prism over a site ring (x east, y north). */
  prism(name: string, ring: LngLat[], y0: number, y1: number, cap: string | null, scale = 1) {
    const r = ccw(ring); let run = 0;
    for (let i = 0; i < r.length; i++) {
      const [ax, ay] = r[i]!, [bx, by] = r[(i + 1) % r.length]!, w = Math.hypot(bx - ax, by - ay);
      this.quad(name, [ax, y0, -ay], [bx, y0, -by], [bx, y1, -by], [ax, y1, -ay], [[run / scale, y0 / scale], [(run + w) / scale, y0 / scale], [(run + w) / scale, y1 / scale], [run / scale, y1 / scale]]);
      run += w;
    }
    if (cap) this.flat(cap, r, y1);
  }
  flat(name: string, ring: LngLat[], y: number) {
    const r = ccw(ring), g = this.part(name), base = g.p.length / 3;
    for (const [x, n] of r) { const v = new THREE.Vector3(x, y, -n).applyMatrix4(this.m); g.p.push(v.x, v.y, v.z); g.n.push(0, 1, 0); g.u.push(x, n); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(r.map(([x, n]) => new THREE.Vector2(x, n)), []) as [number, number, number][]) g.i.push(base + a, base + b, base + c);
  }
  /** A road or kerb: a strip of constant width along a path. */
  ribbon(name: string, path: LngLat[], half: number, y: number, shift = 0) {
    const closed = path.length > 2 && path[0]![0] === path.at(-1)![0] && path[0]![1] === path.at(-1)![1];
    const g = this.part(name); let run = 0; const base = g.p.length / 3;
    path.forEach((p, i) => {
      const before = path[i - 1] ?? (closed ? path.at(-2)! : p), after = path[i + 1] ?? (closed ? path[1]! : p);
      const d1 = unit(p[0] - before[0], p[1] - before[1]), d2 = unit(after[0] - p[0], after[1] - p[1]);
      const a = d1[0] || d1[1] ? d1 : d2, b = d2[0] || d2[1] ? d2 : d1;
      const nx = -(a[1] + b[1]), ny = a[0] + b[0], l = Math.hypot(nx, ny) || 1, m = Math.min(2, 1 / Math.max(0.35, (nx * -a[1] + ny * a[0]) / l));
      if (i) run += Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1]);
      for (const s of [shift - half, shift + half]) { g.p.push(p[0] + (nx / l) * s * m, y, -(p[1] + (ny / l) * s * m)); g.n.push(0, 1, 0); g.u.push(s, run); }
      if (i) { const k = base + i * 2; g.i.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    });
    // Keep the strip facing up whichever way it was drawn.
    const A = new THREE.Vector3(...(g.p.slice(base * 3, base * 3 + 3) as [number, number, number])), B = new THREE.Vector3(...(g.p.slice(base * 3 + 6, base * 3 + 9) as [number, number, number])), C = new THREE.Vector3(...(g.p.slice(base * 3 + 3, base * 3 + 6) as [number, number, number]));
    if (B.sub(A).cross(C.sub(A)).y < 0) { const start = g.i.length - (path.length - 1) * 6; for (let k = start; k < g.i.length; k += 3) [g.i[k + 1], g.i[k + 2]] = [g.i[k + 2]!, g.i[k + 1]!]; }
  }
  /** A wall in the x direction with real openings cut through its thickness. */
  wall(name: string, x: number, y: number, z: number, w: number, h: number, t: number, holes: [x: number, y: number, w: number, h: number][]) {
    const xs = [...new Set([0, w, ...holes.flatMap((o) => [o[0], o[0] + o[2]])])].sort((a, b) => a - b), ys = [...new Set([0, h, ...holes.flatMap((o) => [o[1], o[1] + o[3]])])].sort((a, b) => a - b);
    for (let j = 0; j < ys.length - 1; j++) {
      let from: number | null = null;
      for (let i = 0; i < xs.length; i++) {
        const cx = (xs[i]! + (xs[i + 1] ?? 0)) / 2, cy = (ys[j]! + ys[j + 1]!) / 2;
        const solid = i < xs.length - 1 && !holes.some((o) => cx > o[0] && cx < o[0] + o[2] && cy > o[1] && cy < o[1] + o[3]);
        if (solid && from === null) from = xs[i]!;
        if (!solid && from !== null) { this.box(name, x + from, y + ys[j]!, z, xs[i]! - from, ys[j + 1]! - ys[j]!, t); from = null; }
      }
    }
  }
  build(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    for (const [k, g] of this.parts) {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); b.setIndex(g.i);
      b.computeBoundingSphere(); out.set(k, b);
    }
    return out;
  }
}
const unit = (x: number, y: number): LngLat => { const l = Math.hypot(x, y); return l ? [x / l, y / l] : [0, 0]; };
export const ccw = (r: LngLat[]) => (r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]!; return s + x * b - a * y; }, 0) < 0 ? [...r].reverse() : r);
export function inset(ring: LngLat[], by: number): LngLat[] {
  const r = ccw(ring);
  return r.map((p, i) => {
    const a = r[(i + r.length - 1) % r.length]!, b = r[(i + 1) % r.length]!, d1 = unit(p[0] - a[0], p[1] - a[1]), d2 = unit(b[0] - p[0], b[1] - p[1]);
    const nx = -(d1[1] + d2[1]), ny = d1[0] + d2[0], l = Math.hypot(nx, ny) || 1, m = Math.min(3, 1 / Math.max(0.3, (nx * -d1[1] + ny * d1[0]) / l));
    return [p[0] + (nx / l) * by * m, p[1] + (ny / l) * by * m];
  });
}

/** Joins placed copies of geometries into one. Without `surface` only positions are kept, which is all a shadow needs. */
export function mergePlaced(list: { g: THREE.BufferGeometry; m?: THREE.Matrix4; tint?: THREE.Color }[], o: { surface?: boolean; tint?: boolean }): THREE.BufferGeometry {
  let verts = 0, tris = 0; for (const { g } of list) { const n = g.attributes.position!.count; verts += n; tris += g.index ? g.index.count : n; }
  const p = new Float32Array(verts * 3), n = o.surface ? new Float32Array(verts * 3) : null, u = o.surface ? new Float32Array(verts * 2) : null, c = o.tint ? new Float32Array(verts * 3).fill(1) : null, index = new Uint32Array(tris);
  const v = new THREE.Vector3(), turn = new THREE.Matrix3(); let at = 0, k = 0;
  for (const { g, m, tint } of list) {
    const gp = g.attributes.position!, gn = g.attributes.normal, gu = g.attributes.uv; if (m) turn.getNormalMatrix(m);
    for (let i = 0; i < gp.count; i++) {
      v.fromBufferAttribute(gp, i); if (m) v.applyMatrix4(m); v.toArray(p, (at + i) * 3);
      if (n && gn) { v.fromBufferAttribute(gn, i); if (m) v.applyMatrix3(turn).normalize(); v.toArray(n, (at + i) * 3); }
      if (u && gu) { u[(at + i) * 2] = gu.getX(i); u[(at + i) * 2 + 1] = gu.getY(i); }
      if (c && tint) tint.toArray(c, (at + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = g.index.getX(i) + at; else for (let i = 0; i < gp.count; i++) index[k++] = at + i;
    at += gp.count;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(p, 3)); if (n) out.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (u) out.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (c) out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1)); out.computeBoundingSphere(); return out;
}
