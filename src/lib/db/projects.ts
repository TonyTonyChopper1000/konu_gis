import type { Db } from './connect';
import type { Bounds, ProjectCard, ProjectRecord, ProjectsResponse } from '../types';
import { closeRing, decodeRing } from '../geo';
import { placeOf } from '../register';
import type { Has, Order } from '../search-params';

export interface ProjectQuery { bounds: Bounds; find: string; has: Has[]; area: string | null; draw: string | null; page: number; order?: Order; budget?: number | null }
export const PROJECT_PAGE = 40;
const HAS: Record<Has, string> = { price: `record->'asking'->>'low' is not null`, plan: 'has_plan', survey: `(position = 'parcel' or jsonb_array_length(record->'parcels') > 0)`, done: `status = 'Completed'` };

/** Real projects in the map area. With words to find, the whole register is searched, including projects without a position. */
export async function findProjects(db: Db, q: ProjectQuery): Promise<ProjectsResponse> {
  const values: unknown[] = [], add = (v: unknown) => { values.push(v); return `$${values.length}`; }, where = q.has.map((h) => HAS[h]);
  if (q.budget) where.push(`(record->'asking'->>'low')::numeric <= ${add(q.budget * 1e7)}::numeric`);
  const words = q.find.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (words.length) where.push(...words.map((w) => `position(${add(w)}::text in search) > 0`));
  else {
    where.push(`geom && st_makeenvelope(${q.bounds.map((v) => `${add(v)}::float8`).join(', ')}, 4326)`);
    if (q.area) where.push(`st_covers((select geom from konu.areas where id = ${add(q.area)}), geom)`);
    const ring = q.draw ? decodeRing(q.draw) : null;
    if (ring) where.push(`st_covers(st_makevalid(st_setsrid(st_geomfromgeojson(${add(JSON.stringify({ type: 'Polygon', coordinates: [closeRing(ring)] }))}), 4326)), geom)`);
  }
  const offset = add(q.page * PROJECT_PAGE);
  const [row] = await db.query<{ total: number; unplaced: number; items: ProjectRecord[]; points: ProjectsResponse['points'] }>(`
    with hits as materialized (select id, name, record, geom, has_plan, (record->'asking'->>'low')::float8 as price, builder is not null as told, status = 'Completed' as done, case position when 'parcel' then 0 when 'filed' then 1 else 2 end as sure from konu.projects where ${where.join(' and ') || 'true'}),
    page as (select record, row_number() over (order by ${q.order === 'name' ? 'lower(name),' : q.order === 'low' ? 'price nulls last,' : q.order === 'high' ? 'price desc nulls last,' : ''} told desc, has_plan desc, done desc nulls last, sure, name, id) as rn from hits order by rn limit ${PROJECT_PAGE} offset ${offset})
    select (select count(*)::int from hits) as total, (select count(*)::int from konu.projects where geom is null) as unplaced,
      (select coalesce(jsonb_agg(record order by rn), '[]') from page) as items,
      (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'lng', st_x(geom), 'lat', st_y(geom), 'price', price)), '[]') from hits where geom is not null) as points`, values);
  return { total: row!.total, unplaced: row!.unplaced, items: row!.items.map(toProjectCard), points: row!.points };
}
const toProjectCard = (r: ProjectRecord): ProjectCard => ({ id: r.id, name: r.name, builder: r.builder, place: placeOf(r), status: r.status, rera: r.rera?.number ?? null, survey: r.survey?.text ?? null, position: r.position, hasPlan: r.hasPlan, lng: r.lng, lat: r.lat, homeTypes: r.homeTypes, price: r.asking && { low: r.asking.low, high: r.asking.high, source: r.asking.source.name, updated: r.asking.updated }, land: r.parcels.slice(0, 6).map((p) => p.ring) });

export async function getRecord(db: Db, id: string): Promise<ProjectRecord | null> { return (await db.query<{ record: ProjectRecord }>('select record from konu.projects where id = $1', [id]))[0]?.record ?? null; }
export const projectIds = async (db: Db) => (await db.query<{ id: string }>('select id from konu.projects order by id')).map((x) => x.id);
export const registerCounts = async (db: Db) => (await db.query<{ total: number; parcel: number; filed: number; none: number; builder: number }>(`select count(*)::int as total, count(*) filter (where position = 'parcel')::int as parcel, count(*) filter (where position = 'filed')::int as filed, count(*) filter (where position = 'none')::int as none, count(*) filter (where position = 'builder')::int as builder from konu.projects`))[0]!;
