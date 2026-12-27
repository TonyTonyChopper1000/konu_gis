import { db } from '@/lib/db/client';
import { getRecord } from '@/lib/db/projects';
import { landFor } from '@/lib/db/land';

/** The deed history of a project (?project=) or of one survey parcel (?parcel=). Never includes names or amounts. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams, project = q.get('project'), parcel = q.get('parcel');
  if (!(project ? /^[A-Za-z0-9-]{1,60}$/.test(project) : /^[A-Za-z0-9-]{1,40}$/.test(parcel ?? ''))) return Response.json({ error: 'Name a project or a parcel.' }, { status: 400 });
  try {
    const d = await db(), record = project ? await getRecord(d, project) : null; if (project && !record) return Response.json({ error: 'This project is not in our records.' }, { status: 404 });
    return Response.json({ entries: await landFor(d, project ? { project, parcels: record!.parcels.map((p) => p.gisId) } : { parcels: [parcel!] }) }, { headers: { 'Cache-Control': 'public, max-age=60' } });
  } catch (error) { console.error('land failed', error); return Response.json({ error: 'The deed records are not answering. Try again in a moment.' }, { status: 503 }); }
}
