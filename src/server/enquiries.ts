import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { db } from '@/lib/db/client';
import { CONSENT, enquirySchema } from '@/lib/enquiry';

const PER_HOUR = 5;
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 6000) return Response.json({ error: 'This message is too long.' }, { status: 413 });
  let json: unknown; try { json = JSON.parse(body); } catch { return Response.json({ error: 'The form could not be read.' }, { status: 400 }); }
  const parsed = enquirySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: 'Check the marked fields.', fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) }, { status: 422 });
  const e = parsed.data;
  // Bots fill the hidden field or answer within a second. They get the normal reply and nothing is stored.
  if (e.website || (e.openedMs !== undefined && e.openedMs < 1200)) return Response.json({ ok: true });
  if (e.slot && Date.parse(e.slot) < Date.now()) return Response.json({ error: 'Check the marked fields.', fields: { slot: 'Pick a time in the future' } }, { status: 422 });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const hash = createHash('sha256').update(`${process.env.IP_HASH_SALT ?? 'konu'}:${ip}`).digest('hex');
  const d = await db();
  const [row] = await d.query<{ n: number }>(`select count(*)::int as n from konu.enquiries where ip_hash = $1 and created_at > now() - interval '1 hour'`, [hash]);
  if ((row?.n ?? 0) >= PER_HOUR) return Response.json({ error: 'That is several enquiries within an hour. Try again later, or call KONU.' }, { status: 429 });
  const [saved] = await d.query<{ id: string }>(
    `insert into konu.enquiries (subject_kind, subject_id, kind, name, phone, email, message, slot, consent_text, ip_hash, webhook_status) values ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9,$10,$11) returning id::text`,
    [e.subjectKind, e.subjectId, e.kind, e.name, e.phone, e.email || null, e.message || null, e.slot ?? null, CONSENT, hash, process.env.KONU_LEAD_WEBHOOK_URL ? 'pending' : 'not_configured']);
  const url = process.env.KONU_LEAD_WEBHOOK_URL;
  if (url && saved) after(async () => {
    let status = 'failed';
    try {
      const { website: _w, openedMs: _o, consent: _c, ...lead } = e;
      const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/json', ...(process.env.KONU_LEAD_WEBHOOK_SECRET ? { Authorization: `Bearer ${process.env.KONU_LEAD_WEBHOOK_SECRET}` } : {}) }, body: JSON.stringify({ id: saved.id, ...lead, consentText: CONSENT }) });
      if (r.ok) status = 'sent';
    } catch (error) { console.error('lead webhook failed', error); }
    await d.query('update konu.enquiries set webhook_status = $1 where id = $2::bigint', [status, saved.id]);
  });
  return Response.json({ ok: true });
}
