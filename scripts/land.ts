// The deed history of each project's land.
//   npm run land:sheet -- <out.csv>     writes a sheet with one row per project, ready to fill in
//   npm run land:load -- <file.csv>     checks a filled sheet and saves it in the Postgres named by DATABASE_URL
// Keep filled sheets out of this repository: they name private people, and the repository is public.
import { readFile, writeFile } from 'node:fs/promises';
import projects from '../data/projects.json';
import rera from '../data/rera.json';
import { connect, migrate } from '../src/lib/db/connect';
import { saveLand, unknownProjects } from '../src/lib/db/land';
import { LAND_COLUMNS, readLandCsv, toCsv } from '../src/lib/land';
import { buildRecords, type ReraFile } from '../src/lib/register';
import type { Project } from '../src/lib/types';

async function main() {
  const [what, name] = process.argv.slice(2); if (!name) throw new Error('Give a file name.');
  if (what === 'sheet') {
    const records = buildRecords(projects as unknown as Project[], rera as unknown as ReraFile);
    const rows = records.map((r) => { const known: Record<string, string | null> = { project_id: r.id, project_name: r.name, rera: r.rera?.number ?? null, survey: r.survey?.text ?? null, village: r.village, mandal: r.mandal, district: r.district }; return LAND_COLUMNS.map((c) => known[c] ?? ''); });
    await writeFile(name, '\uFEFF' + toCsv([[...LAND_COLUMNS], ...rows])); console.log(`${rows.length} projects written to ${name}`); return;
  }
  if (what !== 'load') throw new Error('Say "sheet" or "load".');
  const { rows, waiting, problems } = readLandCsv(await readFile(name, 'utf8'));
  if (problems.length) throw new Error(`Nothing was saved. Fix these first:\n${problems.slice(0, 40).join('\n')}${problems.length > 40 ? `\nand ${problems.length - 40} more` : ''}`);
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL; if (!url) throw new Error(`The file is fine: ${rows.length} documents, ${waiting} rows not filled in. Set DATABASE_URL to save them.`);
  const db = await connect({ url });
  try { await migrate(db); const strange = await unknownProjects(db, rows); if (strange.length) throw new Error(`Nothing was saved. These project_id values are not on the site: ${strange.join(', ')}`); console.log(`${await saveLand(db, rows)} documents saved, ${waiting} rows not filled in.`); } finally { await db.close(); }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
