const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** ₹85 L, ₹1.45 Cr, ₹42,000 */
export function shortPrice(rupees: number): string {
  if (rupees >= 9_995_000) return `₹${trim(rupees / 1e7, rupees >= 1e9 ? 0 : 2)} Cr`;
  if (rupees >= 1e5) return `₹${trim(rupees / 1e5, 1)} L`;
  return `₹${grouped.format(Math.round(rupees))}`;
}
/** ₹1,45,00,000 */
export const fullPrice = (rupees: number) => `₹${grouped.format(Math.round(rupees))}`;
export const number = (n: number) => grouped.format(n);

/** Reads "1.45 cr", "85 lakh", "85L", "42000", "1,45,00,000". Returns null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const m = text.trim().toLowerCase().replace(/[₹,\s]/g, '').match(/^(\d+(?:\.\d+)?)(cr|crore|crores|l|lac|lakh|lakhs|k)?$/);
  if (!m) return null;
  const unit = m[2] ?? '';
  const scale = unit.startsWith('c') ? 1e7 : unit.startsWith('l') ? 1e5 : unit === 'k' ? 1e3 : 1;
  return Math.round(Number(m[1]) * scale);
}

export type LandUnit = 'sqyd' | 'gunta' | 'acre';
export const LAND_UNITS: { id: LandUnit; label: string; sqyd: number }[] = [
  { id: 'sqyd', label: 'sq yd', sqyd: 1 }, { id: 'gunta', label: 'guntas', sqyd: 121 }, { id: 'acre', label: 'acres', sqyd: 4840 },
];
export function landArea(sqyd: number, unit: LandUnit): string {
  const u = LAND_UNITS.find((x) => x.id === unit)!;
  const value = sqyd / u.sqyd;
  return `${unit === 'sqyd' ? number(value) : trim(value, 2)} ${u.label}`;
}

/** Monthly instalment for a loan, by the standard reducing-balance formula. */
export function emi(principal: number, yearlyRate: number, years: number): number {
  const n = years * 12; const r = yearlyRate / 1200;
  if (principal <= 0 || n <= 0) return 0;
  return r === 0 ? principal / n : (principal * r * (1 + r) ** n) / ((1 + r) ** n - 1);
}
/** The price whose loan costs `monthly`, with the given down payment. The inverse of emi(). */
export function priceForEmi(monthly: number, yearlyRate: number, years: number, downPct: number): number {
  return monthly / emi(1, yearlyRate, years) / (1 - downPct / 100);
}
