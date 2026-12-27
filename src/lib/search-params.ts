import { z } from 'zod';
import { decodeRing } from './geo';
import { PROPERTY_TYPES, SCORE_KEYS, SCORE_LABEL, TYPE_LABEL, type Bounds, type ScoreKey } from './types';
import { shortPrice } from './format-inr';

/** Every search filter, one flat object. The URL, the API, saved searches and the Ask panel all use it. */
const list = <T extends string>(values: readonly [T, ...T[]]) => z.array(z.enum(values)).min(1).max(values.length);
const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const FACINGS = ['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'] as const;
export const TRAVEL = { car: { label: 'Car', kmh: 24 }, bike: { label: 'Two-wheeler', kmh: 27 }, transit: { label: 'Metro and bus', kmh: 17 }, walk: { label: 'Walk', kmh: 4.5 } } as const;
export type Travel = keyof typeof TRAVEL;

export const filtersSchema = z.object({
  mode: z.enum(['buy', 'rent']).default('buy'),
  type: list(PROPERTY_TYPES).optional(),
  bhk: z.array(int(1, 5)).min(1).max(5).optional(),            // 5 means 5 or more
  baths: int(1, 6).optional(),
  minPrice: int(0, 1e11).optional(), maxPrice: int(0, 1e11).optional(),
  minSize: int(0, 1e7).optional(), maxSize: int(0, 1e7).optional(),
  possession: list(['ready', 'under1', '1to3']).optional(),
  facing: list(FACINGS).optional(),
  minFloor: int(0, 80).optional(), maxAge: int(0, 60).optional(), parking: int(1, 5).optional(),
  furnishing: list(['unfurnished', 'semi', 'full']).optional(),
  gated: z.literal(true).optional(), rera: z.literal(true).optional(),
  approval: list(['HMDA', 'GHMC', 'DTCP']).optional(),
  minSchools: int(1, 10).optional(), minCommute: int(1, 10).optional(), minSunlight: int(1, 10).optional(), minFlood: int(1, 10).optional(),
  commuteTo: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(), commuteBy: z.enum(['car', 'bike', 'transit', 'walk']).optional(), commuteMax: int(5, 120).optional(),
});
export type Filters = z.infer<typeof filtersSchema>;

export const SORTS = { recommended: 'Recommended', newest: 'Newest', priceAsc: 'Price, low to high', priceDesc: 'Price, high to low', area: 'Largest first', perSqft: 'Price per sq ft', score: 'Overall score' } as const;
export type Sort = keyof typeof SORTS;
export const LAYOUTS = { split: 'Split', map: 'Map', grid: 'Grid', table: 'Table' } as const;
export type Layout = keyof typeof LAYOUTS;
export type Weights = Record<ScoreKey, number>;
export const DEFAULT_WEIGHTS: Weights = { schools: 2, commute: 2, sunlight: 2, flood: 2, walk: 2 };

/** What the search shows. Real projects come first; homes are shown once KONU has listed some. */
export type Show = 'projects' | 'homes';
export const HAS = { price: 'With a price', plan: 'With a site plan', survey: 'Matched to the survey map', done: 'Completed' } as const;
export type Has = keyof typeof HAS;
export const ORDERS = { best: 'Best documented', low: 'Price, low to high', high: 'Price, high to low', name: 'Name, A to Z' } as const;
/** Most a person wants to pay, in crore. */
export const BUDGETS = [1.5, 2, 3, 5];
export type Order = keyof typeof ORDERS;
export interface SearchState {
  show: Show; find: string; has: Has[]; order: Order; budget: number | null;
  filters: Filters; sort: Sort; layout: Layout; weights: Weights;
  area: string | null; draw: string | null;
  view: { lng: number; lat: number; zoom: number } | null;
}

const NUMERIC = new Set(['baths', 'minPrice', 'maxPrice', 'minSize', 'maxSize', 'minFloor', 'maxAge', 'parking', 'minSchools', 'minCommute', 'minSunlight', 'minFlood', 'commuteMax']);
const LISTS = new Set(['type', 'bhk', 'possession', 'facing', 'furnishing', 'approval']);
const FLAGS = new Set(['gated', 'rera']);

function parseFilters(q: URLSearchParams): Filters {
  const raw: Record<string, unknown> = {};
  for (const key of Object.keys(filtersSchema.shape)) {
    const v = q.get(key);
    if (v === null || v === '') continue;
    raw[key] = key === 'bhk' ? v.split(',').map(Number) : LISTS.has(key) ? v.split(',') : NUMERIC.has(key) ? Number(v) : FLAGS.has(key) ? v === '1' || undefined : v;
  }
  // A bad value in a shared link drops only that filter, not the whole search.
  const all = filtersSchema.safeParse(raw);
  if (all.success) return all.data;
  for (const issue of all.error.issues) delete raw[String(issue.path[0])];
  return filtersSchema.parse(raw);
}

function parseWeights(text: string | null): Weights {
  const parts = text?.split('-').map(Number);
  if (!parts || parts.length !== SCORE_KEYS.length || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 5) || parts.every((n) => n === 0)) return DEFAULT_WEIGHTS;
  return Object.fromEntries(SCORE_KEYS.map((k, i) => [k, parts[i]!])) as Weights;
}

export function parseSearch(q: URLSearchParams): SearchState {
  const at = q.get('at')?.split(',').map(Number);
  const [lat, lng, zoom] = at ?? [];
  const draw = q.get('draw');
  const area = q.get('area');
  const pick = <T extends object>(options: T, v: string | null, fallback: keyof T) => (v && v in options ? (v as keyof T) : fallback);
  return {
    // Any home filter in a link means homes, so links shared before projects existed still work.
    show: Object.keys(filtersSchema.shape).some((k) => q.has(k)) ? 'homes' : 'projects',
    find: (q.get('find') ?? '').trim().slice(0, 80), has: (q.get('has') ?? '').split(',').filter((h): h is Has => Object.hasOwn(HAS, h)),
    order: pick(ORDERS, q.get('order'), 'best'), budget: BUDGETS.find((b) => String(b) === q.get('budget')) ?? null, filters: parseFilters(q),
    sort: pick(SORTS, q.get('sort'), 'recommended'), layout: pick(LAYOUTS, q.get('layout'), 'split'), weights: parseWeights(q.get('w')),
    draw: draw && decodeRing(draw) ? draw : null,
    area: area && /^[a-z-]{1,40}$/.test(area) ? area : null,
    view: at?.length === 3 && at.every(Number.isFinite) && Math.abs(lat!) < 85 && Math.abs(lng!) <= 180 && zoom! >= 0 && zoom! <= 22 ? { lat: lat!, lng: lng!, zoom: zoom! } : null,
  };
}

export function filterEntries(f: Filters): [string, string][] {
  return Object.entries(f).flatMap(([k, v]): [string, string][] => {
    if (v === undefined || (k === 'mode' && v === 'buy')) return [];
    return [[k, Array.isArray(v) ? v.join(',') : v === true ? '1' : String(v)]];
  });
}
export const weightsText = (w: Weights) => SCORE_KEYS.map((k) => w[k]).join('-');

export function searchToQuery(s: SearchState): string {
  const q = new URLSearchParams(s.show === 'homes' ? [['mode', s.filters.mode], ...filterEntries(s.filters).filter(([k]) => k !== 'mode')] : []);
  if (s.show === 'projects') { if (s.find) q.set('find', s.find); if (s.has.length) q.set('has', s.has.join(',')); if (s.order !== 'best') q.set('order', s.order); if (s.budget) q.set('budget', String(s.budget)); }
  if (s.sort !== 'recommended') q.set('sort', s.sort);
  if (s.layout !== 'split') q.set('layout', s.layout);
  if (weightsText(s.weights) !== weightsText(DEFAULT_WEIGHTS)) q.set('w', weightsText(s.weights));
  if (s.area) q.set('area', s.area);
  if (s.draw) q.set('draw', s.draw);
  if (s.view) q.set('at', `${s.view.lat.toFixed(5)},${s.view.lng.toFixed(5)},${s.view.zoom.toFixed(2)}`);
  return q.toString().replaceAll('%2C', ',').replaceAll('%7E', '~');
}

/** What /api/search accepts, on top of the shared search state. */
export const PAGE_SIZE = 40;
export function parseApiQuery(q: URLSearchParams) {
  const b = q.get('bounds')?.split(',').map(Number);
  if (!b || b.length !== 4 || !b.every(Number.isFinite) || b[0]! >= b[2]! || b[1]! >= b[3]! || b.some((n, i) => Math.abs(n) > (i % 2 ? 90 : 180))) return null;
  const page = Number(q.get('page') ?? 0);
  const zoom = Number(q.get('zoom') ?? 11);
  if (!Number.isInteger(page) || page < 0 || page > 2000 || !Number.isFinite(zoom)) return null;
  return { ...parseSearch(q), bounds: b as unknown as Bounds, zoom: Math.min(22, Math.max(0, zoom)), page };
}

const POSSESSION = { ready: 'Ready to move', under1: 'Possession under 1 year', '1to3': 'Possession in 1 to 3 years' } as const;
const FURNISH = { unfurnished: 'Unfurnished', semi: 'Semi-furnished', full: 'Furnished' } as const;
export interface Chip { keys: (keyof Filters)[]; label: string }

/** Applied filters as removable chips. Also used to say which single filter to relax. */
export function filterChips(f: Filters, places: { id: string; name: string }[] = []): Chip[] {
  const chips: Chip[] = [];
  const add = (keys: (keyof Filters)[], label: string) => chips.push({ keys, label });
  if (f.type) add(['type'], f.type.map((t) => TYPE_LABEL[t]).join(', '));
  if (f.bhk) add(['bhk'], `${[...f.bhk].sort().map((n) => (n === 5 ? '5+' : n)).join(', ')} BHK`);
  if (f.minPrice !== undefined && f.maxPrice !== undefined) add(['minPrice', 'maxPrice'], `${shortPrice(f.minPrice)} to ${shortPrice(f.maxPrice)}`);
  else if (f.minPrice !== undefined) add(['minPrice'], `From ${shortPrice(f.minPrice)}`);
  else if (f.maxPrice !== undefined) add(['maxPrice'], `Up to ${shortPrice(f.maxPrice)}`);
  if (f.baths) add(['baths'], `${f.baths}+ baths`);
  if (f.minSize !== undefined || f.maxSize !== undefined) add(['minSize', 'maxSize'], f.maxSize === undefined ? `From ${f.minSize} sq ft` : f.minSize === undefined ? `Up to ${f.maxSize} sq ft` : `${f.minSize} to ${f.maxSize} sq ft`);
  if (f.possession) add(['possession'], f.possession.map((p) => POSSESSION[p]).join(', '));
  if (f.facing) add(['facing'], `${f.facing.join(', ')} facing`);
  if (f.minFloor !== undefined) add(['minFloor'], `Floor ${f.minFloor} or higher`);
  if (f.maxAge !== undefined) add(['maxAge'], f.maxAge === 0 ? 'Never lived in' : `Up to ${f.maxAge} years old`);
  if (f.parking) add(['parking'], `${f.parking}+ parking`);
  if (f.furnishing) add(['furnishing'], f.furnishing.map((x) => FURNISH[x]).join(', '));
  if (f.gated) add(['gated'], 'Gated community');
  if (f.rera) add(['rera'], 'RERA registered');
  if (f.approval) add(['approval'], `${f.approval.join(', ')} approved`);
  for (const [k, s] of [['minSchools', 'schools'], ['minCommute', 'commute'], ['minSunlight', 'sunlight'], ['minFlood', 'flood']] as const) if (f[k]) add([k], `${SCORE_LABEL[s]} ${f[k]}+`);
  if (f.commuteTo) add(['commuteTo', 'commuteBy', 'commuteMax'], `${f.commuteMax ?? 30} min by ${TRAVEL[f.commuteBy ?? 'car'].label.toLowerCase()} to ${places.find((p) => p.id === f.commuteTo)?.name ?? f.commuteTo}`);
  return chips;
}
export function without(f: Filters, keys: (keyof Filters)[]): Filters {
  const next = { ...f };
  for (const k of keys) delete (next as Record<string, unknown>)[k];
  return next;
}
