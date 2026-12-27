import type { Db } from './connect';
import { LAND_COLUMNS, type LandEntry, type LandRow } from '../land';

const SAVED = ['id', ...LAND_COLUMNS.filter((c) => c !== 'project_name' && c !== 'rera')];
/** Saves checked rows in one statement, so a file goes in whole or not at all. A document already there is corrected, not doubled. */
export async function saveLand(db: Db, rows: LandRow[]) {
  if (!rows.length) return 0;
  await db.query(`insert into konu.land_documents (${SAVED.join(',')}) select ${SAVED.map((c) => `r.${c}`).join(',')} from jsonb_populate_recordset(null::konu.land_documents, $1::text::jsonb) r
    on conflict (id) do update set ${SAVED.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}, loaded_at = now()`, [JSON.stringify(rows)]);
  return rows.length;
}
/** Names, amounts and notes are never selected here, so they cannot reach a page. */
export async function landFor(db: Db, of: { project?: string; parcels: string[] }): Promise<LandEntry[]> {
  return db.query<LandEntry>(`select id, kind, survey, doc_no as "docNo", office, to_char(dated, 'YYYY-MM-DD') as dated, year, extent, earlier_doc as "earlierDoc", covers_from as "coversFrom", covers_to as "coversTo", source, to_char(obtained, 'YYYY-MM-DD') as obtained
    from konu.land_documents where project_id = $1 or gis_id = any(string_to_array($2, ',')) order by year, dated nulls first, id`, [of.project ?? '', of.parcels.join(',')]);
}
/** Projects and parcels in a file that this database does not know. */
export async function unknownProjects(db: Db, rows: LandRow[]) {
  const ids = [...new Set(rows.flatMap((r) => r.project_id ?? []))]; if (!ids.length) return [];
  const have = new Set((await db.query<{ id: string }>(`select id from konu.projects where id = any(string_to_array($1, ','))`, [ids.join(',')])).map((x) => x.id)); return ids.filter((x) => !have.has(x));
}
