// Writes the made-up homes to a file for a test server: tsx tests/fixtures/write.ts <file> [how many]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import areas from '../../data/areas.json';
import type { Area } from '../../src/lib/types';
import { LAND_COLUMNS, toCsv } from '../../src/lib/land';
import { seedListings } from './homes';

const [file, count] = process.argv.slice(2);
if (!file) throw new Error('Name the file to write.');
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(seedListings(areas as unknown as Area[], Number(count ?? 200))));

// Made-up deeds for one project, next to the homes. The names are here to prove they never reach a page.
const deed = { project_id: 'my-home-bhooja', survey: '83/1', village: 'Raidurg', office: 'Test SRO', from_party: 'Hidden Seller', to_party: 'Hidden Buyer', amount: '4321000', source: 'Test certificate', obtained: '2026-12-01' };
const deeds: Partial<Record<(typeof LAND_COLUMNS)[number], string>>[] = [{ ...deed, kind: 'sale', doc_no: '77', dated: '1988-01-02', earlier_doc: '5/1961' }, { ...deed, kind: 'mortgage', doc_no: '1234', dated: '2009-04-30', earlier_doc: '77/1988' }, { ...deed, kind: 'certificate', doc_no: 'EC1', covers_from: '1983', covers_to: '1999' }, { ...deed, kind: 'certificate', doc_no: 'EC2', covers_from: '2005', covers_to: '2026' }];
writeFileSync(path.join(path.dirname(file), 'land.csv'), toCsv([[...LAND_COLUMNS], ...deeds.map((d) => LAND_COLUMNS.map((c) => d[c] ?? ''))]));
