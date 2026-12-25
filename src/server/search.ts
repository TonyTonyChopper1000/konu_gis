import { db } from '@/lib/db/client';
import { search } from '@/lib/db/search';
import { parseApiQuery } from '@/lib/search-params';

export async function GET(request: Request) {
  const q = parseApiQuery(new URL(request.url).searchParams);
  if (!q) return Response.json({ error: 'The map area in this request is not valid.' }, { status: 400 });
  try {
    return Response.json(await search(await db(), q), { headers: { 'Cache-Control': 'public, max-age=20, stale-while-revalidate=60' } });
  } catch (error) {
    console.error('search failed', error);
    return Response.json({ error: 'Search is not answering. Try again in a moment.' }, { status: 503 });
  }
}
