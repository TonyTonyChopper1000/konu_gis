import * as THREE from 'three';
import { seeded } from '@/lib/random';

/** Surface textures drawn in code: colour, normal and roughness from one height field. No downloads. */
function lattice(period: number, seed: number) {
  const r = seeded(seed);
  const v = Float32Array.from({ length: period * period }, () => r.next());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (u: number, w: number) => {
    const x = u * period, y = w * period, xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    const at = (i: number, j: number) => v[(((j % period) + period) % period) * period + (((i % period) + period) % period)]!;
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  };
}
/** Tileable fractal noise, 0 to 1. */
function fbm(seed: number, base: number, octaves: number) {
  const layers = Array.from({ length: octaves }, (_, i) => lattice(base * 2 ** i, seed + i * 17));
  return (u: number, v: number) => { let a = 0.5, s = 0, n = 0; for (const f of layers) { s += a * f(u, v); n += a; a *= 0.5; } return s / n; };
}
type Texel = { c: [number, number, number]; h: number; r: number };
export interface Surface { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

function surface(size: number, metres: number, bump: number, f: (u: number, v: number) => Texel): Surface {
  const c = new Uint8Array(size * size * 4), n = new Uint8Array(size * size * 4), r = new Uint8Array(size * size * 4), h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; const t = f(x / size, y / size);
    h[i] = t.h;
    for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.max(0, Math.min(255, t.c[k]! * 255));
    c[i * 4 + 3] = 255;
    r[i * 4] = r[i * 4 + 2] = 0; r[i * 4 + 1] = Math.max(0, Math.min(255, t.r * 255)); r[i * 4 + 3] = 255;
  }
  const k = (bump * size) / metres;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a: number, b: number) => h[((b + size) % size) * size + ((a + size) % size)]!;
    const dx = (at(x - 1, y) - at(x + 1, y)) * k * 0.5, dy = (at(x, y - 1) - at(x, y + 1)) * k * 0.5, l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    n[i] = (dx / l * 0.5 + 0.5) * 255; n[i + 1] = (dy / l * 0.5 + 0.5) * 255; n[i + 2] = (1 / l * 0.5 + 0.5) * 255; n[i + 3] = 255;
  }
  const make = (d: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / metres); t.anisotropy = 8;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  return { map: make(c, true), normalMap: make(n, false), roughnessMap: make(r, false) };
}
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i]! - x) * t) as [number, number, number];

export type SurfaceName = 'plaster' | 'stone' | 'wood' | 'concrete' | 'asphalt' | 'paving' | 'grass' | 'soil' | 'tile';
export function makeSurfaces(size: number): Record<SurfaceName, Surface> {
  const a = fbm(3, 4, 5), b = fbm(11, 8, 4), fine = fbm(23, 32, 3), slow = fbm(31, 2, 3), grain = lattice(size / 2, 5);
  return {
    plaster: surface(size, 3, 0.0035, (u, v) => { const s = a(u, v), g = grain(u, v); return { c: mix([0.86, 0.845, 0.81], [0.79, 0.77, 0.73], s * 0.7 + g * 0.12), h: fine(u, v) * 0.6 + g * 0.4, r: 0.78 + s * 0.16 }; }),
    stone: surface(size, 2.4, 0.03, (u, v) => {
      const row = Math.floor(v * 12), off = ((row * 37) % 10) / 10, cols = 3 + (row % 2), x = (u * cols + off) % 1, y = (v * 12) % 1;
      const id = (Math.floor(u * cols + off) % cols) * 7 + row * 13, tone = ((id * 97) % 100) / 100, gap = x < 0.012 || y < 0.07 ? 1 : 0;
      return { c: gap ? [0.2, 0.22, 0.24] : mix([0.46, 0.5, 0.54], [0.63, 0.67, 0.71], tone * 0.7 + b(u, v) * 0.4), h: gap ? 0 : 0.6 + tone * 0.3 + b(u, v) * 0.3, r: 0.82 + b(u, v) * 0.12 };
    }),
    wood: surface(size, 1.2, 0.006, (u, v) => {
      const plank = Math.floor(u * 8), edge = (u * 8) % 1 < 0.04, w = a((u * 5 + plank * 0.37) % 1, (v * 0.5 + plank * 0.21) % 1), line = Math.abs(Math.sin((u * 60 + w * 9) * Math.PI));
      return { c: edge ? [0.1, 0.14, 0.19] : mix([0.27, 0.36, 0.45], [0.4, 0.51, 0.61], w * 0.8 + line * 0.18), h: edge ? 0 : 0.7 + line * 0.2, r: 0.5 + line * 0.14 };
    }),
    concrete: surface(size, 4, 0.01, (u, v) => { const s = a(u, v); return { c: mix([0.6, 0.59, 0.57], [0.46, 0.455, 0.44], s), h: fine(u, v), r: 0.8 + s * 0.12 }; }),
    asphalt: surface(size, 5, 0.014, (u, v) => { const g = grain(u, v), s = slow(u, v); return { c: mix([0.15, 0.15, 0.155], [0.25, 0.247, 0.24], g * 0.35 + s * 0.55), h: g, r: 0.86 + s * 0.1 }; }),
    paving: surface(size, 2.4, 0.012, (u, v) => {
      const row = Math.floor(v * 8), x = (u * 4 + (row % 2) * 0.5) % 1, y = (v * 8) % 1, gap = x < 0.02 || y < 0.04, tone = (((Math.floor(u * 4 + (row % 2) * 0.5) % 4) * 31 + row * 17) % 10) / 10;
      return { c: gap ? [0.32, 0.34, 0.36] : mix([0.6, 0.62, 0.64], [0.7, 0.72, 0.74], tone * 0.6 + b(u, v) * 0.5), h: gap ? 0 : 0.8 + tone * 0.1, r: 0.76 + b(u, v) * 0.15 };
    }),
    grass: surface(size, 6, 0.05, (u, v) => { const s = a(u, v), g = grain(u, v), d = slow(u, v); return { c: mix(mix([0.16, 0.235, 0.075], [0.29, 0.37, 0.13], g * 0.55 + s * 0.45), [0.38, 0.36, 0.18], Math.max(0, d - 0.52) * 1.3), h: g * 0.7 + s * 0.3, r: 0.92 }; }),
    soil: surface(size, 7, 0.06, (u, v) => { const s = a(u, v), g = grain(u, v); return { c: mix([0.42, 0.29, 0.19], [0.56, 0.42, 0.29], s * 0.8 + g * 0.2), h: s * 0.6 + g * 0.4, r: 0.93 }; }),
    tile: surface(size, 2, 0.006, (u, v) => { const g = (u * 4) % 1 < 0.02 || (v * 4) % 1 < 0.02; const s = b(u, v); return { c: g ? [0.5, 0.54, 0.58] : mix([0.68, 0.73, 0.77], [0.76, 0.81, 0.85], s), h: g ? 0 : 1, r: 0.6 + s * 0.2 }; }),
  };
}

/** One 4-bay by 4-floor tile of an apartment or office front, with a matching map of lit windows for the night. */
export function makeFacade(kind: 'home' | 'office', seed: number): { map: THREE.Texture; emissiveMap: THREE.Texture; roughnessMap: THREE.Texture; metres: number } {
  const S = 1024, N = 4, r = seeded(seed), cell = S / N;
  const draw = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')!] as const; };
  const [ca, a] = draw(), [cb, e] = draw(), [cc, q] = draw();
  a.fillStyle = kind === 'home' ? '#cfc8bb' : '#8f9698'; a.fillRect(0, 0, S, S); e.fillStyle = '#000'; e.fillRect(0, 0, S, S); q.fillStyle = 'rgb(0,205,0)'; q.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { a.fillStyle = `rgba(${r.chance(0.5) ? '90,80,70' : '255,250,240'},0.035)`; a.fillRect(r.range(0, S), r.range(0, S), r.range(4, 60), r.range(4, 90)); }
  const pane = (x: number, y: number, w: number, h: number, lit: boolean) => {
    const g = a.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#26343a'); g.addColorStop(1, '#4d6066'); a.fillStyle = g; a.fillRect(x, y, w, h);
    a.fillStyle = 'rgba(0,0,0,.45)'; a.fillRect(x, y, w, h * 0.1);
    if (r.chance(0.45)) { a.fillStyle = 'rgba(214,200,178,.35)'; a.fillRect(x, y, w * r.range(0.2, 0.45), h); }
    a.strokeStyle = '#33302c'; a.lineWidth = 5; a.strokeRect(x, y, w, h); a.beginPath(); a.moveTo(x + w / 2, y); a.lineTo(x + w / 2, y + h); a.stroke();
    q.fillStyle = 'rgb(0,38,0)'; q.fillRect(x + 3, y + 3, w - 6, h - 6);
    if (lit) { const c = r.pick(['255,196,120', '255,214,160', '255,226,190']); const eg = e.createLinearGradient(x, y, x, y + h); eg.addColorStop(0, `rgba(${c},.95)`); eg.addColorStop(1, `rgba(${c},.5)`); e.fillStyle = eg; e.fillRect(x + 4, y + 4, w - 8, h - 8); }
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell, y = j * cell;
    if (kind === 'office') { pane(x + 6, y + 26, cell - 12, cell - 44, r.chance(0.35)); continue; }
    if (i % 2 === 0) { // balcony bay: deep shade, sliding door, railing
      a.fillStyle = '#8b8378'; a.fillRect(x + 14, y + 26, cell - 28, cell - 34); a.fillStyle = 'rgba(0,0,0,.33)'; a.fillRect(x + 14, y + 26, cell - 28, 62);
      pane(x + 44, y + 52, cell - 88, cell - 74, r.chance(0.42));
      a.fillStyle = 'rgba(178,196,198,.5)'; a.fillRect(x + 14, y + cell - 92, cell - 28, 72); a.fillStyle = '#3a3632'; a.fillRect(x + 14, y + cell - 96, cell - 28, 6);
    } else { pane(x + 46, y + 74, cell - 92, cell - 150, r.chance(0.36)); a.fillStyle = '#b6ae9f'; a.fillRect(x + 34, y + 60, cell - 68, 13); a.fillStyle = 'rgba(0,0,0,.25)'; a.fillRect(x + 34, y + 73, cell - 68, 12); }
  }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(ca, true), emissiveMap: tex(cb, true), roughnessMap: tex(cc, false), metres: N * 3.3 };
}

/** What shows through a lit window at night: warm wall, ceiling light, curtains, a picture and a plant. */
export function makeRoom(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d')!;
  const w = g.createRadialGradient(256, 130, 10, 256, 200, 380); w.addColorStop(0, '#ffe2b4'); w.addColorStop(0.35, '#d99a58'); w.addColorStop(1, '#5c3418'); g.fillStyle = w; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#fff4dc'; g.beginPath(); g.ellipse(256, 128, 34, 12, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(60,34,18,.75)'; g.fillRect(150, 190, 74, 56); g.fillRect(120, 372, 210, 74); g.fillRect(352, 330, 20, 110); g.beginPath(); g.ellipse(362, 312, 36, 46, 0, 0, 7); g.fill();
  for (const [x, n] of [[0, 9], [426, 9]] as const) for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? 'rgba(214,170,118,.92)' : 'rgba(168,122,78,.94)'; g.fillRect(x + k * 9.6, 0, 10, 512); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.9, 1 / 3.3); t.offset.set(0.1, -0.2); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeLeaves(kind: 'leaf' | 'frond' | 'bloom', colours: string[], seed: number): THREE.Texture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const r = seeded(seed);
  if (kind === 'frond') {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) for (const s of [-1, 1]) { const y = 14 + (i / 46) * 226, len = Math.sin(((i + 4) / 52) * Math.PI) * 108 + 8; g.strokeStyle = r.pick(colours); g.lineWidth = 4.4; g.beginPath(); g.moveTo(S / 2, y); g.quadraticCurveTo(S / 2 + s * len * 0.5, y - 12, S / 2 + s * len, y - 34 + r.range(-3, 3)); g.stroke(); }
    g.strokeStyle = colours[0]!; g.lineWidth = 6; g.beginPath(); g.moveTo(S / 2, 8); g.lineTo(S / 2, 250); g.stroke();
  } else for (let i = 0; i < (kind === 'bloom' ? 420 : 460); i++) {
    const a = r.range(0, 6.283), d = Math.sqrt(r.next()) * 104, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, l = r.range(4.5, 8.5);
    g.save(); g.translate(x, y); g.rotate(r.range(0, 6.283)); g.fillStyle = r.pick(colours); g.globalAlpha = 1; g.beginPath(); g.ellipse(0, 0, l, l * (kind === 'bloom' ? 0.7 : 0.4), 0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
