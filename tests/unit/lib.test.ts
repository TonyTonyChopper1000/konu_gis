import { describe, expect, it } from 'vitest';
import { emi, fullPrice, landArea, parseAmount, priceForEmi, shortPrice } from '@/lib/format-inr';
import { decodeRing, encodeRing, inRing, ringArea, simplify } from '@/lib/geo';
import { filterChips, parseApiQuery, parseSearch, searchToQuery } from '@/lib/search-params';
import projects from '@data/projects.json';
import type { LngLat, Project } from '@/lib/types';

describe('Indian prices', () => {
  it.each([[8_500_000, '₹85 L'], [14_500_000, '₹1.45 Cr'], [9_999_999, '₹1 Cr'], [42_000, '₹42,000'], [100_000, '₹1 L']])('%d is %s', (n, s) => expect(shortPrice(n)).toBe(s));
  it('groups digits the Indian way', () => expect(fullPrice(14_500_000)).toBe('₹1,45,00,000'));
  it.each([['1.45 cr', 14_500_000], ['85 lakh', 8_500_000], ['₹1,45,00,000', 14_500_000], ['42k', 42_000], ['abc', null], ['', null]])('reads %s', (t, n) => expect(parseAmount(t)).toBe(n));
  it('converts land units', () => { expect(landArea(4840, 'acre')).toBe('1 acres'); expect(landArea(242, 'gunta')).toBe('2 guntas'); });
  it('computes EMI and its inverse', () => {
    expect(emi(5_000_000, 8.5, 20)).toBeCloseTo(43391, 0);
    expect(emi(1_200_000, 0, 10)).toBe(10_000);
    expect(priceForEmi(emi(8_000_000, 8.5, 20), 8.5, 20, 20)).toBeCloseTo(10_000_000, 0);
  });
});

describe('the URL', () => {
  it('round-trips a full search', () => {
    const url = 'type=flat,villa&bhk=3,4&maxPrice=30000000&gated=1&commuteTo=hitec-city&commuteMax=30&sort=newest&layout=table&w=5-1-1-0-2&area=kokapet&at=17.40000,78.33000,13.50';
    const s = parseSearch(new URLSearchParams(url));
    expect(s.filters.type).toEqual(['flat', 'villa']);
    expect(s.view).toEqual({ lat: 17.4, lng: 78.33, zoom: 13.5 });
    expect(parseSearch(new URLSearchParams(searchToQuery(s)))).toEqual(s);
  });
  it('opens on real projects, and treats an old link with a home filter as homes', () => {
    expect(parseSearch(new URLSearchParams('')).show).toBe('projects'); expect(parseSearch(new URLSearchParams('bhk=3')).show).toBe('homes'); expect(parseSearch(new URLSearchParams('area=kokapet')).show).toBe('projects');
    const s = parseSearch(new URLSearchParams('find=godrej&has=plan,bad')); expect(s.has).toEqual(['plan']); expect(searchToQuery(s)).toBe('find=godrej&has=plan');
    expect(searchToQuery({ ...s, show: 'homes' })).toBe('mode=buy');
  });
  it('drops only the broken filter from a damaged link', () => {
    const s = parseSearch(new URLSearchParams('type=castle&bhk=3&layout=cube&at=1,2'));
    expect(s.filters).toEqual({ mode: 'buy', bhk: [3] });
    expect(s.layout).toBe('split'); expect(s.view).toBeNull();
  });
  it.each(['', 'bounds=1,2,3', 'bounds=5,5,1,1', 'bounds=1,2,3,x', 'bounds=1,2,3,4&page=-1'])('rejects %s', (t) => expect(parseApiQuery(new URLSearchParams(t))).toBeNull());
  it('groups price limits into one chip', () => expect(filterChips({ mode: 'buy', minPrice: 5e6, maxPrice: 1e7 }).map((c) => c.label)).toEqual(['₹50 L to ₹1 Cr']));
});

describe('outlines', () => {
  const ring: LngLat[] = [[78.3, 17.4], [78.35, 17.4], [78.35, 17.45], [78.3, 17.45]];
  it('round-trips through the URL form', () => expect(decodeRing(encodeRing(ring))).toEqual(ring));
  it('rejects rubbish', () => { expect(decodeRing('zz')).toBeNull(); expect(decodeRing('1~2_3~4')).toBeNull(); });
  it('simplifies a freehand line but keeps its ends', () => { const line: LngLat[] = Array.from({ length: 50 }, (_, i) => [i, Math.sin(i) * 0.01]); const s = simplify(line, 0.1); expect(s).toEqual([line[0], line[49]]); });
});

describe('real projects', () => {
  const all = projects as unknown as Project[];
  it('scales each traced site to its published acres', () => {
    for (const p of all.filter((x) => x.layout)) {
      const acres = Number(p.facts.find((f) => f.label === 'Site area')!.value.split(' ')[0]);
      expect(Math.abs(ringArea(p.layout!.boundary)) / 4046.856).toBeCloseTo(acres, 1);
    }
  });
  it('has as many towers as the builder publishes, all inside the site', () => {
    for (const p of all.filter((x) => x.layout)) {
      const towers = p.layout!.buildings.filter((b) => b.kind === 'tower');
      expect(towers).toHaveLength(Number(p.facts.find((f) => f.label === 'Towers')!.value));
      for (const t of towers) {
        const pts = t.blocks.flat(); const c: LngLat = [pts.reduce((a, b) => a + b[0], 0) / pts.length, pts.reduce((a, b) => a + b[1], 0) / pts.length];
        expect(inRing(c, p.layout!.boundary), `${p.id} ${t.name}`).toBe(true);
      }
    }
  });
  it('gives every fact a source and a date', () => { for (const p of all) { expect(p.source.url).toMatch(/^https:/); expect(p.checked).toMatch(/^\d{4}-/); } });
});
