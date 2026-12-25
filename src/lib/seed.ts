import type { Area, LngLat, Score, ScoreKey } from './types';
import { SCORE_KEYS } from './types';
import { boundsOf, inRing } from './geo';
import { seeded, type Random } from './random';
import { STILLS, stillGroup } from './stills';
import { FACINGS } from './search-params';

/** Fictional listings. Every row is flagged is_demo and shown with a "Demo data" label. */
export type SeedRow = Record<string, unknown> & { id: string; lng: number; lat: number };

// Rough rupees per sq ft, only so demo prices look plausible next to each other. Not market data.
const RATE: Record<string, number> = { kokapet: 9800, gachibowli: 10200, raidurg: 11200, madhapur: 11000, puppalguda: 9200, narsingi: 8800, manikonda: 8400, khanapur: 9000, kondapur: 9300, tellapur: 7600, kollur: 6400, 'osman-nagar': 6700, miyapur: 6600, bachupally: 6000, kompally: 6200, bandlaguda: 6500, uppal: 6000, mokila: 7000, shamshabad: 5400, adibatla: 4900, ghatkesar: 4500, pocharam: 4900 };
const FIRST = ['Neem', 'Lakeside', 'Granite', 'Banyan', 'Terrace', 'Monsoon', 'Courtyard', 'Tamarind', 'Hillcrest', 'Palmyra', 'Deccan', 'Verandah', 'Gulmohar', 'Stonebridge', 'Rain Tree', 'Kite'];
const LAST = ['Residency', 'Heights', 'Court', 'Gardens', 'Enclave', 'Terraces', 'Grove', 'Square'];
const REASON: Record<ScoreKey, [string, string, string]> = {
  schools: ['Several schools close by', 'A few schools within a short drive', 'Schools are some distance away'],
  commute: ['Short trip to the western offices', 'Average trip to the western offices', 'Long trip to the western offices'],
  sunlight: ['Open to the sun for most of the day', 'Sun for part of the day', 'Neighbouring buildings block much of the sun'],
  flood: ['Higher ground, away from lakes', 'Some low ground nearby', 'Close to low ground or a lake'],
  walk: ['Daily needs within a short walk', 'Some daily needs within a walk', 'Most errands need a vehicle'],
};
const DAY = 86_400_000;
const round = (n: number, to: number) => Math.round(n / to) * to;

function pointIn(ring: LngLat[], r: Random): LngLat {
  const [w, s, e, n] = boundsOf(ring);
  for (let i = 0; i < 400; i++) { const p: LngLat = [r.range(w, e), r.range(s, n)]; if (inRing(p, ring)) return p; }
  return ring[0]!;
}

export function seedListings(areas: Area[], count = 200, now = Date.UTC(2026, 11, 20)): SeedRow[] {
  const r = seeded(20261225);
  const west = ['kokapet', 'gachibowli', 'raidurg', 'puppalguda', 'tellapur', 'narsingi', 'madhapur', 'kondapur'];
  const places = areas.filter((a) => a.kind === 'locality').flatMap((a) => (west.includes(a.id) ? [a, a, a] : [a]));
  const rows: SeedRow[] = [];
  let building: { id: string; name: string; left: number; at: LngLat; area: Area; floors: number; shared: object } | null = null;

  while (rows.length < count) {
    const i = rows.length;
    if (!building && r.chance(0.05)) {
      const area = r.pick(places);
      building = { id: `B-${String(i).padStart(4, '0')}`, name: `${r.pick(FIRST)} ${r.pick(LAST)}`, left: r.int(2, 7), at: pointIn(area.ring, r), area, floors: r.int(12, 38), shared: {} };
    }
    const b = building;
    if (building && --building.left < 0) { building = null; continue; }
    const area = b?.area ?? r.pick(places);
    const [lng, lat] = b?.at ?? pointIn(area.ring, r);
    const far = ['mokila', 'adibatla', 'ghatkesar', 'shamshabad', 'pocharam', 'kollur'].includes(area.id);
    const type = b ? 'flat' : r.pick(far ? (['plot', 'plot', 'farmland', 'villa', 'villa', 'flat', 'house'] as const) : (['flat', 'flat', 'flat', 'flat', 'villa', 'villa', 'house', 'plot', 'commercial'] as const));
    const land = type === 'plot' || type === 'farmland';
    const mode = !land && r.chance(0.22) ? 'rent' : 'buy';
    const rate = (RATE[area.id] ?? 6500) * r.range(0.86, 1.18);
    const bhk = land || type === 'commercial' ? null : type === 'flat' ? r.pick([1, 2, 2, 3, 3, 3, 4]) : r.pick([3, 4, 4, 5]);
    const superSqft = land ? null : type === 'commercial' ? round(r.range(900, 9000), 10) : round((type === 'flat' ? 520 : 780) * bhk! * r.range(0.95, 1.35), 5);
    const landSqyd = type === 'plot' ? r.pick([150, 167, 200, 240, 267, 300, 400, 500]) : type === 'farmland' ? 121 * r.int(5, 80) : type === 'villa' || type === 'house' ? r.pick([200, 240, 300, 360, 450]) : null;
    const sale = type === 'farmland' ? landSqyd! * rate * 0.55 : type === 'plot' ? landSqyd! * rate * 5.2 : superSqft! * rate + (landSqyd ?? 0) * rate * 1.6;
    const price = mode === 'rent' ? round((sale * 0.031) / 12, 500) : round(sale, 50_000);
    const listed = now - r.int(0, 160) * DAY - r.int(0, 86_399) * 1000;
    const status = land ? 'ready' : mode === 'rent' ? 'ready' : r.pick(['ready', 'ready', 'under_construction', 'new'] as const);
    const possession = status === 'ready' ? null : new Date(now + r.int(3, 34) * 30 * DAY).toISOString().slice(0, 10);
    const floors = type === 'flat' ? (b?.floors ?? r.int(5, 34)) : type === 'commercial' ? r.int(4, 18) : land ? null : r.int(1, 3);
    const facing = r.pick(FACINGS);
    const updated = new Date(now - r.int(5, 60) * DAY).toISOString();
    const scores: Score[] = SCORE_KEYS.map((key) => {
      if ((land && key === 'sunlight') || r.chance(0.12)) return { key, value: null, reason: null, method: null, source: null, updatedAt: null };
      const value = Math.round(Math.min(10, Math.max(1, r.range(3.2, 9.8) - (far && key !== 'flood' ? 1.4 : 0))) * 10) / 10;
      return { key, value, reason: REASON[key][value >= 7 ? 0 : value >= 4.5 ? 1 : 2], method: 'Demo value made with a fixed random seed. Nothing was measured.', source: 'KONU demo data', updatedAt: updated };
    });
    const score = (k: ScoreKey) => scores.find((s) => s.key === k)!.value;
    const home = b?.name ?? `${r.pick(FIRST)} ${land ? r.pick(['Meadows', 'Fields', 'Acres', 'Layout']) : r.pick(LAST)}`;
    const title = { flat: `${bhk} BHK flat in ${home}`, villa: `${bhk} BHK villa in ${home}`, house: `${bhk} BHK house, ${area.name}`, plot: `${landSqyd} sq yd plot in ${home}`, farmland: `Farmland near ${area.name}`, commercial: `Office space in ${home}` }[type];
    const stills = STILLS[stillGroup(type)];
    const start = r.int(0, stills.length - 1);
    const photos = r.chance(0.05) ? [] : Array.from({ length: Math.min(stills.length, r.int(3, 5)) }, (_, k) => stills[(start + k) % stills.length]!);
    const history = mode === 'buy' && r.chance(0.45)
      ? [{ date: new Date(listed - r.int(60, 400) * DAY).toISOString().slice(0, 10), price: round(price * r.range(0.9, 1.06), 50_000) }, { date: new Date(listed).toISOString().slice(0, 10), price }]
      : [{ date: new Date(listed).toISOString().slice(0, 10), price }];
    const good = [...scores].filter((s) => s.value !== null).sort((x, y) => y.value! - x.value!)[0];
    rows.push({
      id: `KN-${String(i + 1).padStart(5, '0')}`, is_demo: true, mode, type, title,
      description: `${title}, ${facing.toLowerCase()} facing. ${land ? 'The land is level with a road on one side.' : status === 'ready' ? 'It is ready to move into.' : 'Construction is in progress.'} ${good ? `${good.reason}.` : ''} This is a fictional listing made to demonstrate the search.`,
      status, price, bhk, baths: bhk ? Math.min(6, bhk + r.int(0, 1)) : null,
      carpet_sqft: superSqft && r.chance(0.8) ? round(superSqft * 0.69, 5) : null, builtup_sqft: superSqft && r.chance(0.5) ? round(superSqft * 0.8, 5) : null, super_sqft: superSqft, land_sqyd: landSqyd,
      size_sqft: superSqft ?? landSqyd! * 9, facing, floor: type === 'flat' || type === 'commercial' ? r.int(0, floors!) : null, total_floors: floors,
      age_years: land || status !== 'ready' ? null : r.int(0, 14), parking: land ? null : r.int(1, 3), furnishing: land ? null : r.pick(['unfurnished', 'semi', 'full']),
      gated: type === 'farmland' ? false : r.chance(0.65), rera_registered: type === 'farmland' || status === 'ready' ? null : true, approval: far ? r.pick(['HMDA', 'DTCP']) : r.pick(['GHMC', 'HMDA']),
      possession_date: possession, address: `${home}, ${area.name}`, locality: area.name, area_id: area.id,
      building_id: b?.id ?? null, building_name: b?.name ?? null, photos,
      score_schools: score('schools'), score_commute: score('commute'), score_sunlight: score('sunlight'), score_flood: score('flood'), score_walk: score('walk'),
      scores, price_history: history, listed_at: new Date(listed).toISOString(), lng, lat,
    });
  }
  return rows;
}
export const COST_CONFIG = {
  effective_date: '2026-01-01', interest_rate: 8.5, loan_years: 20, down_payment_pct: 20, stamp_duty_pct: 4, transfer_duty_pct: 1.5, registration_pct: 0.5,
  source_name: 'Duty rates for flats inside GHMC, from a published guide. The interest rate is an assumption. Confirm both before paying.',
  source_url: 'https://www.brigadegroup.com/blog/residential/stamp-duty-and-registration-charges-in-hyderabad-telangana',
};
