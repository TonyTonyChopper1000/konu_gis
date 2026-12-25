import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { COST_CONFIG, seedListings } from '../seed';
import type { Area } from '../types';
import { closeRing } from '../geo';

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
async function remote(url: string): Promise<Db> {
  const { default: postgres } = await import('postgres');
  // prepare: false keeps it working behind Supabase's transaction pooler.
  const sql = postgres(url, { prepare: false, max: 5 });
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await sql.unsafe(text, params as never[])) as unknown as T[],
    exec: async (text) => { await sql.unsafe(text); },
    close: () => sql.end(),
  };
}

export async function migrate(db: Db) { await db.exec(await file('supabase/migrations/0001_property_search.sql')); }

const COLUMNS = ['id', 'is_demo', 'mode', 'type', 'title', 'description', 'status', 'price', 'bhk', 'baths', 'carpet_sqft', 'builtup_sqft', 'super_sqft', 'land_sqyd', 'size_sqft', 'facing', 'floor', 'total_floors', 'age_years', 'parking', 'furnishing', 'gated', 'rera_registered', 'approval', 'possession_date', 'address', 'locality', 'area_id', 'building_id', 'building_name', 'photos', 'score_schools', 'score_commute', 'score_sunlight', 'score_flood', 'score_walk', 'scores', 'price_history', 'listed_at'];

/** Loads the demo areas, listings and cost assumptions. Safe to run twice. Never touches rows that are not demo rows. */
export async function seed(db: Db, count = 200) {
  const areas = JSON.parse(await file('data/areas.json')) as Area[];
  await db.query(
    `insert into areas (id, name, kind, mandal, source, geom)
     select a->>'id', a->>'name', a->>'kind', a->>'mandal', a->>'source', st_makevalid(st_setsrid(st_geomfromgeojson((a->'geom')::text), 4326))
     from jsonb_array_elements($1::text::jsonb) a on conflict (id) do nothing`,
    [JSON.stringify(areas.map((a) => ({ ...a, geom: { type: 'Polygon', coordinates: [closeRing(a.ring)] } })))],
  );
  const rows = seedListings(areas, count);
  for (let i = 0; i < rows.length; i += 2000) {
    await db.query(
      `insert into listings (${COLUMNS.join(',')}, geom)
       select ${COLUMNS.map((c) => `r.${c}`).join(',')}, st_setsrid(st_makepoint((x->>'lng')::float8, (x->>'lat')::float8), 4326)
       from jsonb_array_elements($1::text::jsonb) x, jsonb_populate_record(null::listings, x - 'lng' - 'lat') r
       on conflict (id) do nothing`, [JSON.stringify(rows.slice(i, i + 2000))]);
  }
  const keys = Object.keys(COST_CONFIG);
  await db.query(`insert into cost_config (${keys.join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')}) on conflict do nothing`, Object.values(COST_CONFIG));
  await db.exec('analyze listings');
}

export async function connect(options: { url?: string; count?: number } = {}): Promise<Db> {
  const url = options.url ?? process.env.DATABASE_URL;
  if (url) return remote(url);          // set up once with `npm run db:setup`
  const db = await embedded();
  await migrate(db);
  await seed(db, options.count ?? Number(process.env.DEMO_LISTINGS ?? 200));
  return db;
}
