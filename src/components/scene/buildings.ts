import type { SceneTower } from '@/lib/scene/spec';
import { Builder, inset } from './geometry';

/**
 * A contemporary Hyderabad villa, front facing south (+z). Plinth, cut window openings with frames, sills and
 * chajjas, a cantilevered stone room over the car porch, glass balcony, terrace with stair room and water tank.
 */
export function villaParts(variant: number, floors = 2) {
  const b = new Builder(); const F = 3.3, P = 0.6, t = 0.23, W = 9.6, L = -W / 2;
  const wall2 = ['stone', 'wood', 'brick'][variant % 3]!;
  const window = (x: number, y: number, w: number, h: number, z: number, lit = true) => {
    b.box(lit ? 'glassLit' : 'glass', x, y, z - 0.15, w, h, 0.02);
    const f = 0.055; b.box('frame', x, y, z - 0.17, f, h, 0.08); b.box('frame', x + w - f, y, z - 0.17, f, h, 0.08); b.box('frame', x, y + h - f, z - 0.17, w, f, 0.08); b.box('frame', x, y, z - 0.17, w, f, 0.08);
    for (let k = 1; k < Math.round(w / 1.05); k++) b.box('frame', x + (w * k) / Math.round(w / 1.05) - f / 2, y, z - 0.17, f, h, 0.07);
    if (y > P + 0.3) b.box('trim', x - 0.06, y - 0.07, z - 0.16, w + 0.12, 0.07, 0.24);
  };
  const chajja = (x: number, y: number, w: number, z: number) => b.box('trim', x - 0.25, y, z, w + 0.5, 0.09, 0.55);

  b.box('paving', L - 0.2, 0, -6.2, W + 0.4, P, 10.6);
  for (let s = 0; s < 3; s++) b.box('paving', 0.3, 0, 4.4 + s * 0.32, 2.6, P - (s + 1) * 0.15, 0.32);
  // Ground floor, front
  b.wall('plaster', L, P, 4.2 - t, W, F, t, [[0.7, 0.35, 3.3, 2.2], [5.5, 0, 1.35, 2.5], [7.3, 0.9, 1.7, 1.5]]);
  window(L + 0.7, P + 0.35, 3.3, 2.2, 4.2); window(L + 7.3, P + 0.9, 1.7, 1.5, 4.2);
  b.box('door', L + 5.5, P, 4.02, 1.35, 2.5, 0.06); b.box('metal', L + 6.62, P + 0.9, 4.08, 0.04, 0.7, 0.05); chajja(L + 7.3, P + 2.45, 1.7, 4.2);
  for (let k = 0; k < 7; k++) b.box('wood', L + 4.35 + k * 0.15, P, 4.2, 0.06, F, 0.12);
  // Sides and back, every floor
  for (let f = 0; f < floors; f++) {
    const y = P + f * F;
    b.at(W / 2, 0, 0, Math.PI / 2, () => { b.wall('plaster', -4.2, y, -t, 10.2, F, t, [[1.4, 0.9, 1.6, 1.5], [6.2, 0.9, 1.9, 1.5]]); window(-2.8, y + 0.9, 1.6, 1.5, 0, f === 0); window(2, y + 0.9, 1.9, 1.5, 0); chajja(-2.8, y + 2.45, 1.6, 0); chajja(2, y + 2.45, 1.9, 0); });
    b.at(L, 0, 0, -Math.PI / 2, () => { b.wall('plaster', -6, y, -t, 10.2, F, t, [[2, 0.9, 1.7, 1.5], [6.6, 0.9, 1.5, 1.5]]); window(-4, y + 0.9, 1.7, 1.5, 0); window(0.6, y + 0.9, 1.5, 1.5, 0, f === 1); chajja(-4, y + 2.45, 1.7, 0); chajja(0.6, y + 2.45, 1.5, 0); });
    b.at(0, 0, -6, Math.PI, () => { b.wall('plaster', L, y, -t, W, F, t, [[1, 0.9, 1.8, 1.5], [5.6, 0.2, 2.4, 2.3]]); window(L + 1, y + 0.9, 1.8, 1.5, 0); window(L + 5.6, y + 0.2, 2.4, 2.3, 0); });
    b.box('trim', L - 0.12, y + F - 0.14, -6.12, W + 0.24, 0.2, 10.44);
  }
  if (floors > 1) {
    const y = P + F;
    // Upper front wall behind the balcony, then the cantilevered room
    b.wall('plaster', L + 5.2, y, 4.2 - t, W - 5.2, F, t, [[0.5, 0.06, 3.1, 2.4]]); window(L + 5.7, y + 0.06, 3.1, 2.4, 4.2);
    b.box('trim', L - 0.12, y - 0.14, 4.2, 5.44, 0.2, 2.02);
    b.wall(wall2, L, y, 6.1 - t, 5.2, F, t, [[0.8, 0.5, 3.6, 2.1]]); window(L + 0.8, y + 0.5, 3.6, 2.1, 6.1);
    b.box('trim', L + 0.6, y + 2.6, 6.1, 4, 0.1, 0.5); b.box('trim', L + 0.6, y + 0.4, 6.1, 0.1, 2.3, 0.5); b.box('trim', L + 4.5, y + 0.4, 6.1, 0.1, 2.3, 0.5);
    b.at(L, 0, 0, -Math.PI / 2, () => b.box(wall2, 4.2, y, -t, 1.9, F, t)); b.at(L + 5.2, 0, 0, Math.PI / 2, () => b.box(wall2, -6.1, y, -t, 1.9, F, t));
    b.box('trim', L - 0.12, y + F - 0.14, 4.2, 5.44, 0.2, 2.02);
    b.box('concrete', L + 0.1, 0, 5.65, 0.3, y - 0.14, 0.3); b.box('concrete', L + 4.8, 0, 5.65, 0.3, y - 0.14, 0.3);
    // Balcony
    b.box('trim', L + 5.32, y - 0.14, 4.2, W - 5.2, 0.2, 1.7); b.box('tile', L + 5.4, y + 0.06, 4.2, W - 5.45, 0.02, 1.6);
    b.box('rail', L + 5.4, y + 0.12, 5.78, W - 5.45, 0.95, 0.02); b.box('rail', W / 2 - 0.08, y + 0.12, 4.2, 0.02, 0.95, 1.6);
    b.box('metal', L + 5.4, y + 1.07, 5.76, W - 5.45, 0.05, 0.06); b.box('metal', W / 2 - 0.1, y + 1.07, 4.2, 0.06, 0.05, 1.6);
    b.box('plant', L + 5.5, y + 0.1, 5.45, 1.5, 0.45, 0.28);
  }
  // Terrace
  const R = P + floors * F, front = floors > 1 ? 6.1 : 4.2;
  b.box('tile', L, R, -6, W, 0.06, 10.2);
  b.box('plaster', L, R, -6, W, 0.9, 0.15); b.box('plaster', L, R, -6, 0.15, 0.9, front + 6); b.box('plaster', W / 2 - 0.15, R, -6, 0.15, 0.9, 10.2);
  if (floors > 1) { b.box('tile', L, R, 4.2, 5.2, 0.06, 1.9); b.box(wall2, L, R, 5.95, 5.2, 0.9, 0.15); b.box('plaster', L + 5.05, R, 4.2, 0.15, 0.9, 1.9); b.box('plaster', L + 5.2, R, 4.05, W - 5.2, 0.9, 0.15); } else b.box('plaster', L, R, 4.05, W, 0.9, 0.15);
  b.box('plaster', 1.2, R, -5.6, 3.2, 2.5, 3.6); b.box('trim', 1, R + 2.5, -5.8, 3.6, 0.14, 4); b.box('door', 2.2, R, -2.02, 0.95, 2.05, 0.05);
  b.box('tank', 1.7, R + 2.64, -5, 1.25, 1.3, 1.25); b.box('tank', 1.95, R + 3.94, -4.75, 0.75, 0.12, 0.75);
  if (variant !== 1) { for (let k = 0; k < 11; k++) b.box('wood', L + 0.6 + k * 0.42, R + 2.4, 0.2, 0.09, 0.16, 5); for (const [x, z] of [[0.6, 0.4], [4.8, 0.4], [0.6, 4.9], [4.8, 4.9]] as const) b.box('wood', L + x, R, z, 0.13, 2.4, 0.13); }
  return b.build();
}

/** Compound wall, gate, drive and garden path for one 16 x 20 m plot, front facing south (+z). */
export function plotParts(built: boolean) {
  const b = new Builder();
  if (!built) { // an open plot: corner stones and a string line
    for (const [x, z] of [[-7.9, -9.9], [7.7, -9.9], [-7.9, 9.7], [7.7, 9.7]] as const) { b.box('trim', x, 0, z, 0.22, 0.7, 0.22); b.box('marker', x - 0.01, 0.5, z - 0.01, 0.24, 0.14, 0.24); }
    return b.build();
  }
  const H = 1.5;
  b.box('plaster', -8, 0, -10, 16, H, 0.18); b.box('plaster', -8, 0, -10, 0.18, H, 20); b.box('plaster', 7.82, 0, -10, 0.18, H, 20);
  b.box('stone', 0.6, 0, 9.82, 1, H, 0.2); b.box('stone', 3.1, 0, 9.82, 4.9, H, 0.2); b.box('stone', -8, 0, 9.82, 2.6, H, 0.2);
  for (const x of [-8, -0.2, 3, 7.8]) b.box('trim', x - 0.02, H, 9.78, 1, 0.06, 0.28);
  for (let k = 0; k < 30; k++) b.box('metal', -5.35 + k * 0.198, 0.1, 9.88, 0.035, 1.5, 0.05);
  b.box('metal', -5.4, 0.1, 9.86, 6, 0.06, 0.09); b.box('metal', -5.4, 1.55, 9.86, 6, 0.06, 0.09); for (let k = 0; k < 8; k++) b.box('wood', 1.62 + k * 0.185, 0.15, 9.86, 0.14, 1.4, 0.05);
  b.box('paving', -5.3, 0.01, 4.4, 5.8, 0.05, 5.6); b.box('paving', 1.5, 0.01, 5.3, 1.6, 0.05, 4.7);
  // Parked car, simple and quiet
  b.box('car', -4.1, 0.38, 4.9, 1.78, 0.62, 4.3); b.box('glass', -4, 1, 5.9, 1.58, 0.52, 2.2); b.box('car', -3.95, 1.5, 6.05, 1.48, 0.05, 1.9);
  for (const [x, z] of [[-4.15, 5.5], [-2.5, 5.5], [-4.15, 8], [-2.5, 8]] as const) b.box('tyre', x, 0.06, z, 0.22, 0.62, 0.62);
  return b.build();
}

export function towerParts(towers: SceneTower[], metres: number) {
  const b = new Builder();
  for (const t of towers) {
    const glass = t.kind === 'tower' ? 'facade' : t.kind === 'club' ? 'stone' : 'office';
    for (const ring of t.blocks) {
      b.prism('stone', ring, 0, 4.2, null); b.prism(glass, ring, 4.2, t.height, 'concrete', glass === 'stone' ? 1 : metres);
      const lip = inset(ring, -0.22);
      const step = t.floors > 30 ? 2 : 1;
      for (let f = 1; f <= t.floors; f += step) { const y = 4.2 + (f - 1) * ((t.height - 4.2) / Math.max(1, t.floors)); b.prism('trim', lip, y - 0.16, y + 0.1, 'trim'); }
      b.prism('plaster', lip, t.height - 0.2, t.height + 1.3, 'concrete');
    }
    const pts = t.blocks.at(-1)!, cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    if (t.kind !== 'club') { b.box('plaster', cx - 4, t.height, -cy - 3, 8, 4.4, 6); b.box('trim', cx - 4.4, t.height + 4.4, -cy - 3.4, 8.8, 0.3, 6.8); b.box('tank', cx - 2.5, t.height + 4.7, -cy - 1.2, 2.2, 1.9, 2.2); b.box('beacon', cx + 3, t.height + 4.7, -cy, 0.35, 0.5, 0.35); }
  }
  return b.build();
}
