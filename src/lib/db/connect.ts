import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { COST_CONFIG } from '../costs';
import type { Area, Project } from '../types';
import { buildRecords, placeOf, type Extras, type ReraFile } from '../register';
import { closeRing } from '../geo';
import { readLandCsv } from '../land';
import { saveLand } from './land';

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  exec(text: string): Promise<void>;
  close(): Promise<void>;
}

const file = (name: string) => readFile(path.join(process.cwd(), name), 'utf8');

async function embedded(): Promise<Db> {
  const [{ PGlite }, { postgis }] = await Promise.all([import('@electric-sql/pglite'), import('@electric-sql/pglite-postgis')]);
  const pg = await PGlite.create({ extensions: { postgis } });
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    exec: async (text) => { await pg.exec(text); },
    close: () => pg.close(),
  };
}
/** Queries name their tables as konu.something. Vercel's preview copies of the site share the live site's database, so they get a schema of their own. */
export const schemaFor = (env = process.env.VERCEL_ENV) => (env === 'preview' ? 'konu_preview' : 'konu');
async function remote(url: string): Promise<Db> {
  const schema = schemaFor(), own = (text: string) => (schema === 'konu' ? text : text.replace(/\bkonu(?=[.;])/g, schema));
  const { default: postgres } = await import('postgres');
  // prepare: false keeps it working behind Supabase's transaction pooler.
  const sql = postgres(url, { onnotice: () => {}, prepare: false, max: 5 });
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await sql.unsafe(own(text), params as never[])) as unknown as T[],
    exec: async (text) => { await sql.unsafe(own(text)); },
    close: () => sql.end(),
  };
}

/** Every migration, in order. Each one is written so that running it again changes nothing. */
export async function migrate(db: Db) {
  const dir = 'supabase/migrations';
  for (const name of (await readdir(path.join(process.cwd(), dir))).filter((n) => n.endsWith('.sql')).sort()) await db.exec(await file(`${dir}/${name}`));
}

/** Loads the real projects from data/. Rows are refreshed from the files, so correcting a file and deploying corrects the site. */
export async function loadProjects(db: Db) {
  const records = buildRecords(JSON.parse(await file('data/projects.json')) as Project[], JSON.parse(await file('data/rera.json')) as ReraFile, { asking: JSON.parse(await file('data/asking.json')) as Extras['asking'], details: JSON.parse(await file('data/project-details.json')) as Extras['details'], near: JSON.parse(await file('data/nearby.json')) as Extras['near'], more: JSON.parse(await file('data/project-more.json')) as Extras['more'] });
  for (let i = 0; i < records.length; i += 400) {
    const rows = records.slice(i, i + 400).map((r) => ({ id: r.id, record: r, search: [r.name, r.builder, placeOf(r), r.village, r.mandal, r.rera?.number, r.survey?.text].filter(Boolean).join(' ').toLowerCase() }));
    await db.query(
      `insert into konu.projects (id, name, builder, locality, village, mandal, district, status, rera, survey, position, has_plan, record, search, geom)
       select x->>'id', r->>'name', r->>'builder', r->>'locality', r->>'village', r->>'mandal', r->>'district', r->>'status', r->'rera'->>'number', r->'survey'->>'text', r->>'position', (r->>'hasPlan')::boolean, r, x->>'search',
         case when r->>'lng' is null then null else st_setsrid(st_makepoint((r->>'lng')::float8, (r->>'lat')::float8), 4326) end
       from jsonb_array_elements($1::text::jsonb) x, lateral (select x->'record' as r) y
       on conflict (id) do update set name = excluded.name, builder = excluded.builder, locality = excluded.locality, village = excluded.village, mandal = excluded.mandal, district = excluded.district, status = excluded.status, rera = excluded.rera,
         survey = excluded.survey, position = excluded.position, has_plan = excluded.has_plan, record = excluded.record, search = excluded.search, geom = excluded.geom, loaded_at = now()`, [JSON.stringify(rows)]);
  }
  await db.query(`delete from konu.projects where not (id = any(string_to_array($1, ',')))`, [records.map((r) => r.id).join(',')]);
  await db.exec('analyze konu.projects');
  return records.length;
}

const COLUMNS = ['id', 'is_demo', 'mode', 'type', 'title', 'description', 'status', 'price', 'bhk', 'baths', 'carpet_sqft', 'builtup_sqft', 'super_sqft', 'land_sqyd', 'size_sqft', 'facing', 'floor', 'total_floors', 'age_years', 'parking', 'furnishing', 'gated', 'rera_registered', 'approval', 'possession_date', 'address', 'locality', 'area_id', 'building_id', 'building_name', 'photos', 'score_schools', 'score_commute', 'score_sunlight', 'score_flood', 'score_walk', 'scores', 'price_history', 'listed_at'];

/** Loads the areas and the cost assumptions. Safe to run twice. */
export async function loadBasics(db: Db) {
  const areas = JSON.parse(await file('data/areas.json')) as Area[];
  await db.query(
    `insert into konu.areas (id, name, kind, mandal, source, geom)
     select a->>'id', a->>'name', a->>'kind', a->>'mandal', a->>'source', st_makevalid(st_setsrid(st_geomfromgeojson((a->'geom')::text), 4326))
     from jsonb_array_elements($1::text::jsonb) a on conflict (id) do nothing`,
    [JSON.stringify(areas.map((a) => ({ ...a, geom: { type: 'Polygon', coordinates: [closeRing(a.ring)] } })))],
  );
  const keys = Object.keys(COST_CONFIG);
  await db.query(`insert into konu.cost_config (${keys.join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')}) on conflict do nothing`, Object.values(COST_CONFIG));
}

/** Adds homes for sale or rent. An id that is already there is left as it is. */
export async function loadListings(db: Db, rows: Record<string, unknown>[]) {
  for (let i = 0; i < rows.length; i += 2000) {
    await db.query(
      `insert into konu.listings (${COLUMNS.join(',')}, geom)
       select ${COLUMNS.map((c) => `r.${c}`).join(',')}, st_setsrid(st_makepoint((x->>'lng')::float8, (x->>'lat')::float8), 4326)
       from jsonb_array_elements($1::text::jsonb) x, jsonb_populate_record(null::konu.listings, x - 'lng' - 'lat') r
       on conflict (id) do nothing`, [JSON.stringify(rows.slice(i, i + 2000))]);
  }
  await db.exec('analyze konu.listings');
}

export async function connect(options: { url?: string } = {}): Promise<Db> {
  const url = options.url ?? process.env.DATABASE_URL;
  if (url) return remote(url);          // set up by `npm run build`, or by hand with `npm run db:setup`
  const db = await embedded();
  await migrate(db);
  await loadProjects(db);
  await loadBasics(db);
  // Only the browser tests set these, to files made by tests/fixtures/write.ts.
  if (process.env.TEST_HOMES) await loadListings(db, JSON.parse(await readFile(/* turbopackIgnore: true */ process.env.TEST_HOMES, 'utf8')));
  if (process.env.TEST_LAND) await saveLand(db, readLandCsv(await readFile(/* turbopackIgnore: true */ process.env.TEST_LAND, 'utf8')).rows);
  return db;
}
