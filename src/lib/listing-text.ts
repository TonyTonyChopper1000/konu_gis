import type { ListingCard } from './types';
import { TYPE_LABEL } from './types';
import { landArea, number, shortPrice, type LandUnit } from './format-inr';

/** The one area that matters most for this home, always with the name of its kind. */
export function mainArea(l: ListingCard, unit: LandUnit): { value: string; kind: string } | null {
  if (l.landSqyd && (l.type === 'plot' || l.type === 'farmland')) return { value: landArea(l.landSqyd, unit), kind: 'land' };
  if (l.carpetSqft) return { value: `${number(l.carpetSqft)} sq ft`, kind: 'carpet' };
  if (l.builtupSqft) return { value: `${number(l.builtupSqft)} sq ft`, kind: 'built-up' };
  if (l.superSqft) return { value: `${number(l.superSqft)} sq ft`, kind: 'super built-up' };
  return l.landSqyd ? { value: landArea(l.landSqyd, unit), kind: 'land' } : null;
}
export const homeName = (l: ListingCard) => `${l.bhk ? `${l.bhk} BHK ` : ''}${l.bhk ? TYPE_LABEL[l.type].toLowerCase() : TYPE_LABEL[l.type]}`;
export const priceText = (l: Pick<ListingCard, 'price' | 'mode'>) => `${shortPrice(l.price)}${l.mode === 'rent' ? ' a month' : ''}`;
const month = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
export const monthOf = (d: string) => month.format(new Date(d));
export const possession = (l: ListingCard) => (l.status === 'ready' ? 'Ready to move' : l.possessionDate ? `Possession ${monthOf(l.possessionDate)}` : null);
/** Up to three facts. Missing ones are left out rather than shown as blank. */
export function keyFacts(l: ListingCard): string[] {
  const land = l.type === 'plot' || l.type === 'farmland';
  return [l.facing && `${l.facing} facing`, !land && l.floor !== null && l.totalFloors ? (l.floor === 0 ? `Ground of ${l.totalFloors} floors` : `Floor ${l.floor} of ${l.totalFloors}`) : null, l.approval && land ? `${l.approval} approved` : null, land ? null : possession(l), l.baths ? `${l.baths} baths` : null, l.gated ? 'Gated' : null].filter((x): x is string => !!x).slice(0, 3);
}
export const badges = (l: ListingCard) => [l.status === 'new' && 'New project', l.reraRegistered && 'RERA (demo)', l.gated && 'Gated'].filter((x): x is string => !!x).slice(0, 1);
export const perSqft = (l: ListingCard) => (l.mode === 'buy' && l.sizeSqft ? Math.round(l.price / l.sizeSqft) : null);
export const scoreWord = (v: number) => (v >= 8 ? 'Very good' : v >= 6.5 ? 'Good' : v >= 5 ? 'Fair' : 'Weak');
export const scoreTone = (v: number) => (v >= 6.5 ? 'text-good' : v >= 5 ? 'text-mid' : 'text-low');
/** Weighted mean of the scores that exist. */
export function overall(l: ListingCard, w: Record<string, number>): number | null {
  let a = 0, b = 0; for (const s of l.scores) if (s.value !== null) { a += s.value * (w[s.key] ?? 0); b += w[s.key] ?? 0; } return b ? Math.round((a / b) * 10) / 10 : null;
}
/** Says why a home ranks where it does under "Recommended". */
export function whyRanked(l: ListingCard, w: Record<string, number>): string {
  const best = l.scores.filter((s) => s.value !== null && (w[s.key] ?? 0) > 0).sort((a, b) => b.value! * w[b.key]! - a.value! * w[a.key]!).slice(0, 2);
  const names = { schools: 'schools', commute: 'commute', sunlight: 'sunlight', flood: 'flood safety', walk: 'walkability' };
  return best.length ? `Ranked by ${best.map((s) => `${names[s.key]} ${s.value!.toFixed(1)}`).join(' and ')}` : 'Ranked by newest, because it has no scores yet';
}
