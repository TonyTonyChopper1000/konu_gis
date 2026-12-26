// Writes the made-up homes to a file for a test server: tsx tests/fixtures/write.ts <file> [how many]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import areas from '../../data/areas.json';
import type { Area } from '../../src/lib/types';
import { seedListings } from './homes';

const [file, count] = process.argv.slice(2);
if (!file) throw new Error('Name the file to write.');
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(seedListings(areas as unknown as Area[], Number(count ?? 200))));
