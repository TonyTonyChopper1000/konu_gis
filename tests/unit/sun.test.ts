import { describe, expect, it } from 'vitest';
import { blocked, daylight, istDate, istNow, sunAt, sunHours } from '@/lib/scene/sun';
import { demoScene, projectScene } from '@/lib/scene/spec';
import projects from '@data/projects.json';
import type { Project } from '@/lib/types';

const [LAT, LNG] = [17.4, 78.35];
describe('sun position in Hyderabad', () => {
  it('converts India time', () => { expect(istDate('2026-06-21', 720).toISOString()).toBe('2026-06-21T06:30:00.000Z'); expect(istNow(new Date('2026-12-25T20:00:00Z'))).toEqual({ day: '2026-12-26', minutes: 90 }); });
  it('is in the east in the morning and the west in the evening', () => { expect(sunAt('2026-03-20', 480, LAT, LNG).dir[0]).toBeGreaterThan(0.7); expect(sunAt('2026-03-20', 1020, LAT, LNG).dir[0]).toBeLessThan(-0.7); });
  // Independent check: noon altitude = 90 - |latitude - declination|, declination +-23.44 degrees at the solstices.
  it('matches the textbook noon altitude at both solstices', () => {
    const top = (day: string) => Math.max(...Array.from({ length: 120 }, (_, i) => sunAt(day, 660 + i, LAT, LNG).altitude));
    expect(top('2026-06-21')).toBeCloseTo(90 - (23.44 - LAT), 0); expect(top('2026-12-21')).toBeCloseTo(90 - (23.44 + LAT), 0);
  });
  it('stands north of overhead in June and south in December (z points south)', () => { expect(sunAt('2026-06-21', 737, LAT, LNG).dir[2]).toBeLessThan(0); expect(sunAt('2026-12-21', 737, LAT, LNG).dir[2]).toBeGreaterThan(0.5); });
  it('has longer days in June', () => { const j = daylight('2026-06-21', LAT, LNG); const d = daylight('2026-12-21', LAT, LNG); expect(j.sunset - j.sunrise).toBeGreaterThan(780); expect(d.sunset - d.sunrise).toBeLessThan(690); });
});
describe('shade', () => {
  const wall = [{ id: 'w', height: 30, ring: [[10, -50], [12, -50], [12, 50], [10, 50]] as [number, number][] }];
  const morning = sunAt('2026-03-20', 480, LAT, LNG); const evening = sunAt('2026-03-20', 1020, LAT, LNG);
  it('comes from a wall on the sun side only', () => { expect(blocked(0, 0, 0, morning, wall)).toBe(true); expect(blocked(0, 0, 0, evening, wall)).toBe(false); expect(blocked(0, 0, 31, morning, wall)).toBe(false); });
  it('counts no sun at night', () => expect(blocked(0, 0, 0, sunAt('2026-03-20', 1320, LAT, LNG), [])).toBe(true));
  it('gives fewer sun hours beside towers than the length of the day', () => {
    const spec = projectScene((projects as unknown as Project[]).find((p) => p.id === 'my-home-udyan')!)!;
    const h = sunHours(spec, 'tower-5', '2026-12-21');
    expect(h).toBeGreaterThan(2); expect(h).toBeLessThan(11.2);
  });
  it('focuses a home that exists', () => { for (const t of ['flat', 'villa', 'house', 'plot', 'farmland', 'commercial'] as const) { const s = demoScene(t, { id: 'KN-00007', title: 't', price: 1e7, lat: LAT, lng: LNG }); expect([...s.homes, ...s.towers].some((h) => h.id === s.focus)).toBe(true); } });
});
