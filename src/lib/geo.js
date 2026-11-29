// Small geometry and formatting helpers. Areas and centres come from the map
// outline, so they are approximate.

const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;
const SQM_PER_ACRE = 4046.8564224;
const GUNTAS_PER_ACRE = 40;

const outerRings = (geometry) => (
  geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
);

// Area and centroid of one ring on a flat plane scaled for latitude lat0.
// Coordinates are taken relative to the ring's first point to keep the sums precise.
function ringMeasure(ring, lat0) {
  const kx = EARTH_RADIUS_M * RAD * Math.cos(lat0 * RAD);
  const ky = EARTH_RADIUS_M * RAD;
  const [ox, oy] = ring[0];
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const x1 = (ring[i][0] - ox) * kx;
    const y1 = (ring[i][1] - oy) * ky;
    const x2 = (ring[i + 1][0] - ox) * kx;
    const y2 = (ring[i + 1][1] - oy) * ky;
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  area /= 2;    // signed: positive when the ring runs anti-clockwise
  if (area === 0) return { area: 0, centre: ring[0] };
  return {
    area: Math.abs(area),
    centre: [ox + cx / (6 * area) / kx, oy + cy / (6 * area) / ky],
  };
}

export function boundsOf(features) {
  const box = [180, 90, -180, -90];
  for (const feature of features) {
    for (const polygon of outerRings(feature.geometry)) {
      for (const [x, y] of polygon[0]) {
        if (x < box[0]) box[0] = x;
        if (y < box[1]) box[1] = y;
        if (x > box[2]) box[2] = x;
        if (y > box[3]) box[3] = y;
      }
    }
  }
  return box;
}

/** Area in square metres and a centre point for a parcel. */
export function measure(feature) {
  const polygons = outerRings(feature.geometry);
  const lat0 = polygons[0][0][0][1];
  let area = 0;
  let largest = { area: -1, centre: polygons[0][0][0] };
  for (const [outer, ...holes] of polygons) {
    const shell = ringMeasure(outer, lat0);
    area += shell.area;
    for (const hole of holes) area -= ringMeasure(hole, lat0).area;
    if (shell.area > largest.area) largest = shell;
  }
  return { areaSqM: Math.max(area, 0), centre: largest.centre, parts: polygons.length };
}

export const boxesTouch = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const twoPlaces = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatCount = (n) => whole.format(n);

export function formatArea(areaSqM) {
  const acres = areaSqM / SQM_PER_ACRE;
  let wholeAcres = Math.floor(acres);
  let guntas = Math.round((acres - wholeAcres) * GUNTAS_PER_ACRE);
  if (guntas === GUNTAS_PER_ACRE) { wholeAcres += 1; guntas = 0; }
  return {
    acres: `${twoPlaces.format(acres)} acres`,
    acresGuntas: `${whole.format(wholeAcres)} ac ${guntas} gu`,
    hectares: `${twoPlaces.format(areaSqM / 10_000)} ha`,
    squareMetres: `${whole.format(areaSqM)} m²`,
  };
}

export function formatCentre([lon, lat]) {
  return {
    shown: `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(5)}° ${lon >= 0 ? 'E' : 'W'}`,
    copied: `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
  };
}

const oneOrTwo = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

/** Indian short form for big counts: 38.2 L (lakh), 1.4 Cr (crore). */
export function formatShort(n) {
  if (n >= 1e7) return `${oneOrTwo.format(n / 1e7)} Cr`;
  if (n >= 1e5) return `${oneOrTwo.format(n / 1e5)} L`;
  return whole.format(n);
}
