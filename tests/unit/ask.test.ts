import { describe, expect, it } from 'vitest';
import { parseAsk } from '@/lib/ask';
import { enquirySchema } from '@/lib/enquiry';

const areas = [{ id: 'inside-orr', name: 'Inside ORR' }, { id: 'kokapet', name: 'Kokapet' }, { id: 'mokila', name: 'Mokila' }];
describe('ask', () => {
  it('reads the example from the brief', () => {
    expect(parseAsk('3 BHK villa near Kokapet under 3 crore, morning sun', areas)).toEqual({ by: 'rules', area: 'kokapet', missing: [], filters: { type: ['villa'], bhk: [3], maxPrice: 30_000_000, facing: ['East', 'North-East', 'South-East'] } });
  });
  it('reads rent, ranges and a commute', () => {
    expect(parseAsk('2 or 3 bhk flat for rent, 30 minutes to HITEC City by metro', areas).filters).toMatchObject({ mode: 'rent', bhk: [2, 3], type: ['flat'], commuteTo: 'hitec-city', commuteMax: 30, commuteBy: 'transit' });
    expect(parseAsk('plots in Mokila 80 lakh to 1.5 cr HMDA', areas)).toMatchObject({ area: 'mokila', filters: { minPrice: 8_000_000, maxPrice: 15_000_000, approval: ['HMDA'], type: ['plot'] } });
  });
  it('says what it could not apply', () => {
    const r = parseAsk('pet friendly flat in Warangal with lake view', areas);
    expect(r.missing).toHaveLength(3); expect(r.filters).toEqual({ type: ['flat'] });
  });
  it('does not read minutes or BHK as money', () => expect(parseAsk('under 30 min to Gachibowli', areas).filters.maxPrice).toBeUndefined());
});
describe('enquiry form', () => {
  const good = { subjectKind: 'property', subjectId: 'KN-00001', kind: 'visit', name: 'Test Person', phone: '98480 12345', consent: true };
  it('accepts an Indian mobile and an NRI number', () => { expect(enquirySchema.safeParse(good).success).toBe(true); expect(enquirySchema.safeParse({ ...good, phone: '+1 415 555 2671' }).success).toBe(true); });
  it('needs consent and a real number', () => { expect(enquirySchema.safeParse({ ...good, consent: false }).success).toBe(false); expect(enquirySchema.safeParse({ ...good, phone: '12345' }).success).toBe(false); });
});
