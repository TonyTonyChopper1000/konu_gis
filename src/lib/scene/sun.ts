import { getPosition, getTimes } from 'suncalc';
import type { LngLat } from '../types';
import type { SceneSpec } from './spec';
import { centreOf } from './spec';

/** Hyderabad keeps one offset all year. */
const IST = 330;
/** `day` is YYYY-MM-DD in India; `minutes` is minutes after midnight there. */
export const istDate = (day: string, minutes: number) => new Date(Date.parse(`${day}T00:00:00Z`) + (minutes - IST) * 60_000);
export function istNow(now = new Date()): { day: string; minutes: number } {
  const d = new Date(now.getTime() + IST * 60_000);
  return { day: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
export const clock = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

export interface Sun { azimuth: number; altitude: number; dir: [x: number, y: number, z: number] }
/** Direction towards the sun in the three.js world: x east, y up, z south. */
export function sunAt(day: string, minutes: number, lat: number, lng: number): Sun {
  const { azimuth, altitude } = getPosition(istDate(day, minutes), lat, lng);
  const a = (azimuth * Math.PI) / 180; const h = (altitude * Math.PI) / 180;
  return { azimuth, altitude, dir: [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)] };
}
export function daylight(day: string, lat: number, lng: number) {
  const t = getTimes(istDate(day, 720), lat, lng, 0, IST);
  const at = (d: Date | null) => (d ? istNow(d).minutes : 0);
  return { sunrise: at(t.sunrise), sunset: at(t.sunset) };
}

export interface Occluder { ring: LngLat[]; height: number; id: string }
/** True when the ray from (x, y, up) towards the sun passes through a building. */
export function blocked(x: number, y: number, up: number, sun: Sun, occluders: Occluder[], ignore?: string): boolean {
  const [dx, dy, dz] = [sun.dir[0], -sun.dir[2], sun.dir[1]];
  if (dz <= 0) return true;
  for (const o of occluders) {
    if (o.id === ignore || o.height <= up) continue;
    const reach = (o.height - up) / dz;                   // the ray is above the roof beyond this distance
    for (let i = 0, j = o.ring.length - 1; i < o.ring.length; j = i++) {
      const [ax, ay] = o.ring[j]!; const [bx, by] = o.ring[i]!;
      const ex = bx - ax; const ey = by - ay;
      const det = ex * dy - ey * dx;
      if (Math.abs(det) < 1e-9) continue;
      const t = (ex * (ay - y) - ey * (ax - x)) / det;
      const s = (dx * (ay - y) - dy * (ax - x)) / det;
      if (t > 1e-6 && t <= reach && s >= 0 && s <= 1) return true;
    }
  }
  return false;
}

export const villaHeight = (floors: number) => 0.6 + floors * 3.3 + 0.9;
export function occludersOf(spec: SceneSpec): Occluder[] {
  return [
    ...spec.homes.filter((h) => h.built).map((h) => ({ id: h.id, height: villaHeight(h.floors), ring: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): LngLat => [h.x + (i * h.w) / 2, h.y + (j * h.d) / 2]) })),
    ...spec.towers.flatMap((t) => t.blocks.map((ring) => ({ id: t.id, height: t.height, ring }))),
  ];
}

/** Hours of direct sun on a building's roof line or a plot's centre, sampled every 10 minutes. */
export function sunHours(spec: SceneSpec, id: string, day: string): number {
  const home = spec.homes.find((h) => h.id === id);
  const tower = spec.towers.find((t) => t.id === id);
  const at: LngLat = home ? [home.x, home.y] : tower ? centreOf(tower.blocks.flat()) : [0, 0];
  const up = home ? (home.built ? villaHeight(home.floors) - 1.2 : 1.5) : tower ? tower.height * 0.5 : 1.5;
  const all = occludersOf(spec);
  let n = 0;
  for (let m = 300; m < 1200; m += 10) {
    const s = sunAt(day, m, spec.lat, spec.lng);
    if (s.altitude > 0 && !blocked(at[0], at[1], up, s, all, id)) n++;
  }
  return Math.round((n / 6) * 10) / 10;
}
