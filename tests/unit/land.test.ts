import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, type Db } from '@/lib/db/connect';
import { landFor, saveLand, unknownProjects } from '@/lib/db/land';
import { LAND_COLUMNS, landChain, parseCsv, readLandCsv, toCsv, unsearchedYears } from '@/lib/land';

const sheet = (...rows: Partial<Record<(typeof LAND_COLUMNS)[number], string>>[]) => toCsv([[...LAND_COLUMNS], ...rows.map((r) => LAND_COLUMNS.map((c) => r[c] ?? ''))]);
const deed = { project_id: 'my-home-bhooja', survey: '83/1', village: 'Raidurg', kind: 'sale', doc_no: '1234', office: 'Test SRO', dated: '2009-04-30', from_party: 'Private Seller', to_party: 'Private Buyer', amount: '₹1,25,000', source: 'Test certificate', obtained: '2026-12-01', note: 'Private note' };
describe('reading a deed sheet', () => {
  it('reads quotes, commas, line breaks and a byte mark', () => { expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n')).toEqual([['a', 'b'], ['x, "y"\nz', '2']]); expect(() => parseCsv('"a')).toThrow('never closed'); });
  it('passes over rows nobody has filled in', () => expect(readLandCsv(sheet({ project_id: 'x', survey: '1', village: 'v' }, deed))).toMatchObject({ waiting: 1, problems: [], rows: [{ year: 2009, amount: 125000 }] }));
  it.each([[{ source: '' }, 'source'], [{ obtained: '' }, 'obtained'], [{ kind: 'gossip' }, 'kind'], [{ kind: '' }, 'kind'], [{ dated: '2009-02-31' }, 'dated'], [{ dated: '' }, 'year'], [{ doc_no: '' }, 'doc_no'], [{ project_id: '' }, 'project_id'], [{ kind: 'certificate' }, 'covers_from']])('refuses %j', (bad, word) => { const r = readLandCsv(sheet({ ...deed, ...bad })); expect(r.rows).toEqual([]); expect(r.problems.join()).toContain(word); });
  it('refuses the same document twice and columns it does not know', () => { expect(readLandCsv(sheet(deed, deed)).problems.join()).toContain('twice'); expect(readLandCsv('survey,owner\n1,x').problems.join()).toContain('owner'); });
});
describe('the deed table', () => {
  let db: Db; beforeAll(async () => { db = await connect({ url: '' }); }); afterAll(() => db.close());
  const rows = readLandCsv(sheet(deed, { ...deed, doc_no: '77', dated: '1988-01-02', earlier_doc: '5/1961' }, { ...deed, doc_no: '900', dated: '2015-06-01', earlier_doc: '1234/2009' }, { ...deed, kind: 'certificate', doc_no: 'EC1', dated: '', covers_from: '1983', covers_to: '1999' }, { ...deed, kind: 'certificate', doc_no: 'EC2', dated: '', covers_from: '2005', covers_to: '2026' })).rows;
  it('starts empty: no deed is ever invented', async () => expect((await db.query<{ n: number }>('select count(*)::int as n from konu.land_documents'))[0]!.n).toBe(0));
  it('saves a file once, however often it is loaded, and gives no names or amounts back', async () => {
    await saveLand(db, rows); await saveLand(db, rows); const got = await landFor(db, { project: 'my-home-bhooja', parcels: [] }); expect(got).toHaveLength(5); expect(got[0]).toMatchObject({ docNo: '77', dated: '1988-01-02', obtained: '2026-12-01' }); expect(JSON.stringify(got)).not.toMatch(/Private|125000/);
    expect(landChain(got).filter((e) => e.missingEarlier).map((e) => e.docNo)).toEqual(['77']); expect(unsearchedYears(got)).toEqual([[2000, 2004]]); expect(await landFor(db, { parcels: ['TG-1'] })).toEqual([]);
  });
  it('spots a project that is not on the site', async () => expect(await unknownProjects(db, [{ ...rows[0]!, project_id: 'nope' }, rows[0]!])).toEqual(['nope']));
});
