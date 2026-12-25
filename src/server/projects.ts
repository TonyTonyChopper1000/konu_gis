import { db } from '@/lib/db/client';
import { findProjects, getRecord } from '@/lib/db/projects';
import { parseApiQuery } from '@/lib/search-params';

export async function GET(request: Request) {
  const url = new URL(request.url), id = url.searchParams.get('id'), headers = { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=600' };
  try {
    if (id !== null) {
      const record = /^[A-Za-z0-9-]{1,60}$/.test(id) ? await getRecord(await db(), id) : null;
      return record ? Response.json({ record }, { headers }) : Response.json({ error: 'This project is not in our records.' }, { status: 404 });
    }
    const q = parseApiQuery(url.searchParams); if (!q) return Response.json({ error: 'The map area in this request is not valid.' }, { status: 400 });
    return Response.json(await findProjects(await db(), q), { headers });
  } catch (error) { console.error('projects failed', error); return Response.json({ error: 'The project records are not answering. Try again in a moment.' }, { status: 503 }); }
}
