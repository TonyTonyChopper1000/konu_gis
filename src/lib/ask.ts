import { z } from 'zod';
import { filtersSchema, FACINGS, type Filters } from './search-params';
import { parseAmount } from './format-inr';
import { PLACES } from './places';
import { PROPERTY_TYPES, type Listing, TYPE_LABEL, SCORE_LABEL, type ScoreKey } from './types';
import { fullPrice, landArea, number } from './format-inr';

/** What the Ask panel gets back: a checked filter object, a place, and what could not be applied. */
export const askSchema = z.object({ filters: filtersSchema.partial(), area: z.string().nullable(), missing: z.array(z.string().max(160)).max(6) });
export type AskResult = z.infer<typeof askSchema> & { by: 'model' | 'rules' };
export interface AreaName { id: string; name: string }

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const TYPES: [RegExp, (typeof PROPERTY_TYPES)[number]][] = [[/\bvillas?\b/, 'villa'], [/\b(flats?|apartments?)\b/, 'flat'], [/\bindependent (house|home)s?\b|\bhouses?\b/, 'house'], [/\bplots?\b/, 'plot'], [/\b(farm ?land|agricultural|farms?)\b/, 'farmland'], [/\b(office|commercial|shop|showroom)s?\b/, 'commercial']];
const UNKNOWN: [RegExp, string][] = [
  [/\b(vaa?stu)\b/, 'Vaastu: listings do not record it. Facing is the closest filter.'], [/\b(pet|dog|cat)s?\b/, 'Pets: listings do not record a pet policy.'],
  [/\b(lake|garden|city|park) view\b/, 'View: listings do not record what a home looks out on.'], [/\b(quiet|peaceful|noise)\b/, 'Noise: there is no noise data yet.'],
  [/\b(air quality|clean air|pollution)\b/, 'Air quality: there is no air data yet.'], [/\b(safe area|crime|safety)\b/, 'Crime or safety: there is no source for this.'],
  [/\b(pool|gym|clubhouse)\b/, 'Pool, gym and clubhouse: listings do not record amenities yet.'], [/\b(school|metro|hospital)s? (within|under) \d/, 'Exact distance to a school or metro: use the score filters or the map layers.'],
];

/** Reads a plain sentence with fixed rules. Used when no model key is set, and as the fallback when the model fails. */
export function parseAsk(text: string, areas: AreaName[]): AskResult {
  const t = ` ${text.toLowerCase().replace(/[,;!?]/g, ' ').replace(/\s+/g, ' ')} `; const f: Partial<Filters> = {}; const missing: string[] = [];
  if (/\b(rent|rental|lease|to let)\b/.test(t)) f.mode = 'rent'; else if (/\b(buy|purchase|sale)\b/.test(t)) f.mode = 'buy';
  const type = TYPES.filter(([re]) => re.test(t)).map(([, v]) => v); if (type.length) f.type = [...new Set(type)];
  const bhk = [...t.matchAll(/\b(\d|one|two|three|four|five)(?:\s*(?:or|to|-|\/)\s*(\d|one|two|three|four|five))?\s*(?:\+\s*)?(?:bhk|bed ?rooms?|beds?)\b/g)].flatMap((m) => [m[1], m[2]].filter(Boolean).map((x) => WORDS[x!] ?? Number(x))).filter((n) => n >= 1).map((n) => Math.min(5, n));
  if (bhk.length) f.bhk = [...new Set(bhk)].sort();
  const amount = '(₹?\\s*[\\d.]+\\s*(?:crores?|cr|lakhs?|lacs?|l|k)?)';
  const unitOf = (s: string) => /(crores?|cr|lakhs?|lacs?|l|k)\s*$/.exec(s)?.[1] ?? '';
  const range = t.match(new RegExp(`(?:between|from)?\\s*${amount}\\s*(?:to|and|-)\\s*${amount}(?!\\s*(?:bhk|bed|min|sq|floor))`));
  const money = (s: string, unit = '') => { const v = parseAmount(unitOf(s) ? s : `${s.trim()} ${unit}`); return v && v >= 1000 ? v : null; };
  if (range && (unitOf(range[2]!) || unitOf(range[1]!))) { const u = unitOf(range[2]!); const lo = money(range[1]!, u), hi = money(range[2]!); if (lo && hi) { f.minPrice = Math.min(lo, hi); f.maxPrice = Math.max(lo, hi); } }
  else {
    const hi = t.match(new RegExp(`(?:under|below|upto|up to|within|less than|max(?:imum)?|budget(?: of)?)\\s*${amount}(?!\\s*(?:min|km|sq|floor|bhk))`)), lo = t.match(new RegExp(`(?:above|over|more than|min(?:imum)?|at least)\\s*${amount}(?!\\s*(?:min|km|sq|floor|bhk|bath|year))`));
    const a = hi && money(hi[1]!), b = lo && money(lo[1]!); if (a) f.maxPrice = a; if (b) f.minPrice = b;
  }
  const sizes = t.match(/(?:above|over|more than|at least|min(?:imum)?)\s*([\d,]+)\s*sq\.? ?ft/); if (sizes) f.minSize = Number(sizes[1]!.replace(/,/g, ''));
  const baths = t.match(/(\d)\+?\s*bath/); if (baths) f.baths = Math.min(6, Math.max(1, Number(baths[1])));
  const facing = [...t.matchAll(/\b((?:north|south)[ -]?(?:east|west)|north|south|east|west)[ -]?facing\b/g)].map((m) => FACINGS.find((x) => x.toLowerCase().replace('-', '') === m[1]!.replace(/[ -]/g, ''))).filter((x) => x !== undefined);
  if (facing.length) f.facing = [...new Set(facing)];
  if (/\bmorning sun(light)?\b/.test(t) && !facing.length) f.facing = ['East', 'North-East', 'South-East'];
  if (/\bevening sun(light)?\b/.test(t) && !facing.length) f.facing = ['West', 'South-West', 'North-West'];
  if (/\b(sunny|bright|natural light|good light)\b/.test(t)) f.minSunlight = 7;
  if (/\b(good schools?|near schools?|schools? nearby)\b/.test(t)) f.minSchools = 7;
  if (/\b(no flood|flood[- ]?(safe|free)|not flood)/.test(t)) f.minFlood = 7;
  if (/\bready to move|\bready possession|\bimmediate\b/.test(t)) f.possession = ['ready'];
  if (/\bunder construction\b/.test(t)) f.possession = ['under1', '1to3'];
  if (/\bgated\b/.test(t)) f.gated = true; if (/\brera\b/.test(t)) f.rera = true;
  const ap = (['HMDA', 'GHMC', 'DTCP'] as const).filter((x) => t.includes(x.toLowerCase())); if (ap.length) f.approval = [...ap];
  if (/\bsemi[- ]?furnished\b/.test(t)) f.furnishing = ['semi']; else if (/\bunfurnished\b/.test(t)) f.furnishing = ['unfurnished']; else if (/\bfurnished\b/.test(t)) f.furnishing = ['full'];
  const mins = t.match(/(\d{1,3})\s*(?:min|mins|minutes)\b/), place = PLACES.find((p) => t.includes(p.name.toLowerCase()) || (p.id === 'hitec-city' && /\bhi-?tech? ?city\b/.test(t)));
  if (mins && place) { f.commuteTo = place.id; f.commuteMax = Math.min(120, Math.max(5, Number(mins[1]))); f.commuteBy = /\b(walk|walking)\b/.test(t) ? 'walk' : /\b(metro|bus)\b/.test(t) ? 'transit' : /\b(bike|scooter)\b/.test(t) ? 'bike' : 'car'; }
  const area = areas.find((a) => a.id !== 'inside-orr' && t.includes(` ${a.name.toLowerCase()}`))?.id ?? null;
  if (!area && !place) { const near = text.match(/\b(?:near|in|at|around)\s+([A-Z][A-Za-z]+(?: [A-Z][a-z]+)?)/); if (near) missing.push(`${near[1]}: KONU has no outline for this place. Move the map there or draw the area.`); }
  for (const [re, m] of UNKNOWN) if (re.test(t)) missing.push(m);
  const ok = filtersSchema.partial().safeParse(f); return { filters: ok.success ? strip(ok.data, f) : {}, area, missing, by: 'rules' };
}
/** zod fills in the default mode; keep only what was really asked for. */
export const strip = (parsed: Partial<Filters>, asked: object): Partial<Filters> => Object.fromEntries(Object.entries(parsed).filter(([k, v]) => v !== undefined && v !== null && k in asked)) as Partial<Filters>;

export interface Answer { text: string; field: string; anchor: string }
/** Answers a question about one home from its stored fields only, and says which field it used. */
export function answerFrom(l: Listing, question: string): Answer | null {
  const q = question.toLowerCase(); const none = (field: string, anchor: string): Answer => ({ text: `${field} is not recorded for this listing.`, field, anchor });
  const score = (k: ScoreKey, anchor: string): Answer => { const s = l.scores.find((x) => x.key === k); return s && s.value !== null ? { text: `${SCORE_LABEL[k]} scores ${s.value.toFixed(1)} out of 10. ${s.reason ?? ''}`.trim(), field: `${SCORE_LABEL[k]} score`, anchor } : { text: `${SCORE_LABEL[k]}: not enough data yet.`, field: `${SCORE_LABEL[k]} score`, anchor }; };
  if (/\b(price|cost|how much|rent)\b/.test(q)) return { text: `${fullPrice(l.price)}${l.mode === 'rent' ? ' a month' : ''}.`, field: 'Price', anchor: 'price' };
  if (/\b(fac(?:e|es|ing)|vaastu|vastu)\b/.test(q)) return l.facing ? { text: `It faces ${l.facing}.`, field: 'Facing', anchor: 'about' } : none('Facing', 'about');
  if (/\b(sun|light|bright)/.test(q)) return score('sunlight', 'sunlight');
  if (/\bflood|\bwater ?log/.test(q)) return score('flood', 'risks'); if (/\bschool/.test(q)) return score('schools', 'neighbourhood');
  if (/\b(commute|office|traffic)\b/.test(q)) return score('commute', 'neighbourhood'); if (/\bwalk/.test(q)) return score('walk', 'neighbourhood');
  if (/\brera\b/.test(q)) return l.reraRegistered === null ? none('RERA status', 'legal') : { text: l.reraRegistered ? 'It is marked as RERA registered in this demo record. No number is shown because the home is fictional.' : 'It is not marked as RERA registered.', field: 'RERA status', anchor: 'legal' };
  if (/\b(approv|hmda|ghmc|dtcp)/.test(q)) return l.approval ? { text: `The approving authority is recorded as ${l.approval}.`, field: 'Approval authority', anchor: 'legal' } : none('Approval authority', 'legal');
  if (/\b(possession|ready|move in|handover)\b/.test(q)) return { text: l.status === 'ready' ? 'It is ready to move in.' : l.possessionDate ? `Possession is expected on ${l.possessionDate}.` : 'Possession date is not recorded.', field: 'Possession', anchor: 'about' };
  if (/\b(size|area|big|sq)\b/.test(q)) { const a = [l.carpetSqft && `carpet ${number(l.carpetSqft)} sq ft`, l.builtupSqft && `built-up ${number(l.builtupSqft)} sq ft`, l.superSqft && `super built-up ${number(l.superSqft)} sq ft`, l.landSqyd && `land ${landArea(l.landSqyd, 'sqyd')}`].filter(Boolean); return { text: `${a.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()), field: 'Area', anchor: 'about' }; }
  if (/\b(floor)\b/.test(q)) return l.floor !== null ? { text: `Floor ${l.floor} of ${l.totalFloors}.`, field: 'Floor', anchor: 'about' } : none('Floor', 'about');
  if (/\bpark/.test(q)) return l.parking !== null ? { text: `${l.parking} parking ${l.parking === 1 ? 'space' : 'spaces'}.`, field: 'Parking', anchor: 'about' } : none('Parking', 'about');
  if (/\bfurnish/.test(q)) return l.furnishing ? { text: { unfurnished: 'Unfurnished.', semi: 'Semi-furnished.', full: 'Fully furnished.' }[l.furnishing], field: 'Furnishing', anchor: 'about' } : none('Furnishing', 'about');
  if (/\b(age|old)\b/.test(q)) return l.ageYears !== null ? { text: l.ageYears === 0 ? 'It has not been lived in.' : `${l.ageYears} years old.`, field: 'Age', anchor: 'about' } : none('Age', 'about');
  if (/\b(where|address|location)\b/.test(q)) return { text: `${l.address}. The pin is approximate.`, field: 'Address', anchor: 'price' };
  if (/\b(type|bhk|bedroom)/.test(q)) return { text: `${l.bhk ? `${l.bhk} BHK ` : ''}${TYPE_LABEL[l.type].toLowerCase()}.`.replace(/^./, (c) => c.toUpperCase()), field: 'Home type', anchor: 'about' };
  return null;
}
