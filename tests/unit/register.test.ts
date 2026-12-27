import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import projects from '@data/projects.json';
import rera from '@data/rera.json';
import asking from '@data/asking.json';
import details from '@data/project-details.json';
import near from '@data/nearby.json';
import more from '@data/project-more.json';
import { connect, loadProjects, migrate, type Db } from '@/lib/db/connect';
import { findProjects, getRecord, projectIds, registerCounts, type ProjectQuery } from '@/lib/db/projects';
import { onRecord } from '@/lib/legal';
import { buildRecords, surveyNumbers, type Extras, type ReraFile } from '@/lib/register';
import type { Project } from '@/lib/types';

const file = rera as unknown as ReraFile, extras = { asking, details, near, more } as unknown as Extras, records = buildRecords(projects as unknown as Project[], file, extras), one = (id: string) => records.find((r) => r.id === id)!;
const q = (over: Partial<ProjectQuery> = {}): ProjectQuery => ({ bounds: [77, 15, 82, 20], find: '', has: [], area: null, draw: null, page: 0, ...over });

describe('records', () => {
  it('reads survey ranges and parts', () => { expect([...surveyNumbers('38 to 41, 45/P & 147(P)')]).toEqual([38, 39, 40, 41, 45, 147]); expect([...surveyNumbers('83/1')]).toEqual([83]); });
  it('has one record per RERA number', () => { const n = records.flatMap((r) => (r.rera ? [r.rera.number] : [])); expect(new Set(n).size).toBe(n.length); expect(new Set(records.map((r) => r.id)).size).toBe(records.length); });
  it('gives every stated fact a source and a date', () => { for (const r of records) for (const x of onRecord(r, '2026-11-29')) if (x.finding !== 'none') { expect(x.source, `${r.id} ${x.key}`).toBeTruthy(); expect(x.source!.checked).toMatch(/^2026-/); } });
  it('says so when the builder gives no RERA number, and never fills one in', () => { const b = one('my-home-bhooja'); expect(b.rera).toBeNull(); expect(onRecord(b, '2026-11-29')[0]!.finding).toBe('none'); });
  it('compares the builder’s pin with the survey map', () => { expect(one('my-home-tarkshya').under).toMatchObject({ survey: '147', agrees: true }); expect(one('my-home-tarkshya').rera!.onMap).toBe(true); expect(one('my-home-bhooja').under!.agrees).toBe(false); expect(one('my-home-bhooja').parcels).toEqual([]); });
  it('gives every price a portal, a month and a real project, low before high', () => { for (const [id, a] of Object.entries(asking)) { expect(one(id).asking).toBeTruthy(); for (const x of [a, ...a.also]) { expect(x.low).toBeLessThan(x.high); expect(x.source.url).toMatch(/^https:/); expect(x.source.checked).toMatch(/^2026-/); expect(x.updated).toMatch(/^2026-\d\d$/); } } expect(records.filter((r) => r.asking)).toHaveLength(Object.keys(asking).length); });
  it('keeps no boundary notes or user ids from RERA', () => expect(JSON.stringify(rera)).not.toMatch(/boundr|userid/i));
  it('pins only positions inside Telangana', () => { for (const r of records) if (r.lat !== null) { expect(r.lat).toBeGreaterThan(15.8); expect(r.lat).toBeLessThan(19.95); expect(r.lng).toBeGreaterThan(77.1); expect(r.lng).toBeLessThan(81.4); } else expect(r.position).toBe('none'); });
});
describe('the projects table', () => {
  let db: Db; beforeAll(async () => { db = await connect({ url: '' }); }); afterAll(() => db.close());
  it('holds every record, and loading twice changes nothing', async () => { const before = await registerCounts(db); expect(before.total).toBe(records.length); await migrate(db); await loadProjects(db); expect(await registerCounts(db)).toEqual(before); expect(await projectIds(db)).toHaveLength(records.length); });
  it('list, count and points agree', async () => { const r = await findProjects(db, q()); expect(r.points).toHaveLength(r.total); expect(r.items).toHaveLength(40); expect(r.items[0]!.name).toBe('My Home Bhooja'); const last = await findProjects(db, q({ page: Math.floor(r.total / 40) })); expect(last.items).toHaveLength(r.total % 40); });
  it('finds unpinned projects by number, and treats the words as text', async () => { const none = records.find((r) => r.position === 'none')!; expect((await findProjects(db, q({ find: none.rera!.number.toLowerCase(), bounds: [1, 1, 2, 2] }))).items[0]!.id).toBe(none.id); expect((await findProjects(db, q({ find: "%' or 1=1 --" }))).total).toBe(0); });
  it('filters by plan and by status', async () => { expect((await findProjects(db, q({ has: ['plan'] }))).total).toBe(records.filter((r) => r.hasPlan).length); expect((await findProjects(db, q({ has: ['done', 'plan'] }))).items.map((x) => x.name)).toEqual(['My Home Bhooja', 'My Home Tridasa']); });
  it('filters by budget and sorts by price', async () => { const r = await findProjects(db, q({ budget: 1.5, order: 'high' })); expect(r.items.map((x) => x.name)).toEqual(['My Home Sayuk', 'My Home Tridasa', 'My Home Akrida', 'My Home Vipina', 'My Home Udyan']); });
  it('returns a whole record', async () => { expect(await getRecord(db, 'my-home-tarkshya')).toEqual(JSON.parse(JSON.stringify(one('my-home-tarkshya')))); expect(await getRecord(db, 'nope')).toBeNull(); });
});
