import { z } from 'zod';

export const LAND_KINDS = {
  sale: 'Sale deed', gift: 'Gift deed', partition: 'Partition', settlement: 'Settlement deed', release: 'Release deed', inheritance: 'Inheritance', development: 'Development agreement', agreement: 'Agreement of sale',
  mortgage: 'Mortgage', mortgage_release: 'Mortgage released', lease: 'Lease', conversion: 'Land use conversion', court: 'Court order', pahani: 'Pahani entry', certificate: 'Encumbrance certificate', other: 'Other document',
} as const;
export type LandKind = keyof typeof LAND_KINDS;

/** What the public site shows. Names, amounts and private notes stay in the database. */
export interface LandEntry { id: string; kind: LandKind; survey: string; docNo: string | null; office: string | null; dated: string | null; year: number; extent: string | null; earlierDoc: string | null; coversFrom: number | null; coversTo: number | null; source: string; obtained: string }

export const LAND_COLUMNS = ['project_id', 'project_name', 'rera', 'gis_id', 'survey', 'village', 'mandal', 'district', 'kind', 'doc_no', 'office', 'dated', 'year', 'from_party', 'to_party', 'extent', 'amount', 'earlier_doc', 'covers_from', 'covers_to', 'source', 'obtained', 'note'] as const;
const text = z.string().trim().max(400).transform((v) => v || null), whole = z.string().trim().regex(/^\d*$/, 'must be a whole number').transform((v) => (v ? Number(v) : null));
const day = z.string().trim().refine((v) => !v || (/^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)), 'must be a real date written as 2009-04-30').transform((v) => v || null);
const rowSchema = z.object({
  project_id: text, gis_id: text, survey: z.string().trim().min(1, 'is missing'), village: z.string().trim().min(1, 'is missing'), mandal: text, district: text,
  kind: z.string().trim().toLowerCase().pipe(z.enum(Object.keys(LAND_KINDS) as [LandKind, ...LandKind[]], `must be one of: ${Object.keys(LAND_KINDS).join(', ')}`)),
  doc_no: text, office: text, dated: day, year: whole, from_party: text, to_party: text, extent: text,
  amount: z.string().trim().transform((v) => v.replace(/[₹,\s]/g, '')).pipe(z.string().regex(/^\d*(\.\d+)?$/, 'must be a number')).transform((v) => (v ? Number(v) : null)),
  earlier_doc: text, covers_from: whole, covers_to: whole, source: z.string().trim().min(1, 'is missing: say which paper this was read from'), obtained: day.refine((v) => v !== null, 'is missing: say when the paper was obtained'), note: text,
});
export type LandRow = Omit<z.infer<typeof rowSchema>, 'year'> & { id: string; year: number };

/** A spreadsheet saved as CSV: quotes, commas and line breaks inside quotes, Windows line ends, a leading byte mark. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false; const t = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Error('A quotation mark is opened and never closed.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export const toCsv = (rows: (string | null | undefined)[][]) => rows.map((r) => r.map((v) => { const s = v ?? ''; return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';

/** Checks every row. A row whose `kind` is empty has not been filled in yet and is passed over. Any problem means nothing should be saved. */
export function readLandCsv(input: string): { rows: LandRow[]; waiting: number; problems: string[] } {
  const [head, ...body] = parseCsv(input), names = (head ?? []).map((h) => h.trim().toLowerCase()), problems: string[] = [], rows = new Map<string, LandRow>(); let waiting = 0;
  const unknown = names.filter((n) => n && !(LAND_COLUMNS as readonly string[]).includes(n)), missing = ['survey', 'village', 'kind', 'source', 'obtained'].filter((n) => !names.includes(n));
  if (unknown.length) problems.push(`Unknown columns: ${unknown.join(', ')}`); if (missing.length) problems.push(`Missing columns: ${missing.join(', ')}`); if (problems.length) return { rows: [], waiting, problems };
  body.forEach((cells, i) => {
    const raw = Object.fromEntries(LAND_COLUMNS.map((n) => [n, cells[names.indexOf(n)] ?? ''])), line = `Row ${i + 2}`;
    if (!raw.kind!.trim()) { if (['doc_no', 'from_party', 'to_party', 'dated', 'source'].some((k) => raw[k]!.trim())) problems.push(`${line}: kind is missing`); else waiting++; return; }
    const r = rowSchema.safeParse(raw); if (!r.success) { problems.push(...r.error.issues.map((x) => `${line}: ${String(x.path[0])} ${x.message}`)); return; }
    const v = r.data, year = v.year ?? (v.dated ? Number(v.dated.slice(0, 4)) : v.covers_to), before = problems.length;
    if (!v.project_id && !v.gis_id) problems.push(`${line}: give a project_id or a gis_id`);
    if (year === null || year < 1850 || year > 2100) problems.push(`${line}: give the date or the year of the document`);
    if (v.dated && v.year && !v.dated.startsWith(String(v.year)) && Math.abs(Number(v.dated.slice(0, 4)) - v.year) > 1) problems.push(`${line}: the date and the year do not agree`);
    if (v.kind === 'certificate' && (v.covers_from === null || v.covers_to === null || v.covers_from > v.covers_to)) problems.push(`${line}: a certificate needs the years it covers, in covers_from and covers_to`);
    if (!v.doc_no && !['pahani', 'inheritance', 'other'].includes(v.kind)) problems.push(`${line}: doc_no is missing`);
    if (problems.length > before) return;
    const id = [v.project_id ?? v.gis_id, v.survey, v.kind, v.office, v.doc_no ?? v.dated, year].map((x) => String(x ?? '').toLowerCase().replace(/\s+/g, ' ')).join('|');
    if (rows.has(id)) problems.push(`${line}: the same document is in this file twice`); else rows.set(id, { ...v, id, year: year! });
  });
  return { rows: [...rows.values()], waiting, problems };
}

const key = (doc: string) => doc.toLowerCase().replace(/\s/g, '').replace(/^0+/, '');
/** The history in order, saying where the chain breaks: a document that names an earlier one we do not hold. */
export function landChain(entries: LandEntry[]) {
  const held = new Set(entries.flatMap((e) => (e.docNo ? [key(e.docNo), key(`${e.docNo}/${e.year}`)] : [])));
  return [...entries].sort((a, b) => a.year - b.year || (a.dated ?? '').localeCompare(b.dated ?? '')).map((e) => ({ ...e, missingEarlier: !!e.earlierDoc && !held.has(key(e.earlierDoc)) }));
}
/** Years that no certificate covers, from the first year searched to the last. */
export function unsearchedYears(entries: LandEntry[]): [number, number][] {
  const spans = entries.filter((e) => e.kind === 'certificate').map((e) => [e.coversFrom!, e.coversTo!] as const).sort((a, b) => a[0] - b[0]), gaps: [number, number][] = []; let to: number | null = null;
  for (const [a, b] of spans) { if (to !== null && a > to + 1) gaps.push([to + 1, a - 1]); to = Math.max(to ?? b, b); }
  return gaps;
}
