/* Named places near each My Home project, read from OpenStreetMap through OpenFreeMap's public tiles.
   Run: node scripts/build-nearby.mjs <date read>. Distances are straight lines, not roads. */
import { readFileSync, writeFileSync } from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
const day = process.argv[2]; if (!/^\d{4}-\d\d-\d\d$/.test(day ?? '')) throw new Error('Give the date read, like 2026-12-27');
const KINDS = { schools: ['school', 'college', 'university'], hospitals: ['hospital', 'clinic'], shops: ['mall', 'supermarket', 'grocery'], stations: ['railway', 'subway', 'station'] };
const NOT = /\b(dental|veterinary|vet|driving|dance|music|coaching)\b|^dr\b/i;
const projects = JSON.parse(readFileSync('data/projects.json', 'utf8')), { tiles: [url] } = await (await fetch('https://tiles.openfreemap.org/planet')).json(), Z = 14, N = 2 ** Z, seen = new Map();
const X = (lng) => ((lng + 180) / 360) * N, Y = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N;
const tile = (x, y) => { const k = `${x}/${y}`; if (!seen.has(k)) seen.set(k, fetch(url.replace('{z}', Z).replace('{x}', x).replace('{y}', y)).then(async (r) => { if (!r.ok) throw new Error(`${k}: ${r.status}`); const l = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer()))).layers.poi, out = []; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i), g = f.toGeoJSON(x, y, Z); if (g.geometry.type === 'Point') out.push({ p: f.properties, at: g.geometry.coordinates }); } return out; })); return seen.get(k); };
const res = {};
for (const p of projects) {
  const all = [], cx = Math.floor(X(p.lng)), cy = Math.floor(Y(p.lat)), k = Math.cos((p.lat * Math.PI) / 180);
  for (const t of await Promise.all([-2, -1, 0, 1, 2].flatMap((a) => [-2, -1, 0, 1, 2].map((b) => tile(cx + a, cy + b))))) all.push(...t);
  const near = {};
  for (const [kind, classes] of Object.entries(KINDS)) {
    const got = new Map();
    for (const { p: q, at } of all) { const name = (q['name:en'] ?? q.name ?? '').trim(); if (name.length < 4 || !/[a-z]/i.test(name) || NOT.test(name) || !(classes.includes(q.class) || classes.includes(q.subclass))) continue; const km = Math.hypot((at[0] - p.lng) * 111.32 * k, (at[1] - p.lat) * 110.574), id = name.toLowerCase().replace(/[^a-z0-9]/g, ''); if (km <= 4.5 && !(got.get(id)?.[1] <= km)) got.set(id, [name, Math.round(km * 10) / 10]); }
    near[kind] = [...got.values()].sort((a, b) => a[1] - b[1]).slice(0, 5);
  }
  res[p.id] = { checked: day, ...near };
}
writeFileSync('data/nearby.json', JSON.stringify(res, null, 1).replace(/\[\n\s+("(?:[^"\\]|\\.)*"),\n\s+([\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
console.log(JSON.stringify(res['my-home-vyoma'], null, 1)); for (const [k, v] of Object.entries(res)) console.log(k, ...Object.keys(KINDS).map((x) => v[x].length));
