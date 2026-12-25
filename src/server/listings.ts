import areas from '@data/areas.json';
import { db } from '@/lib/db/client';
import { costConfig, getListings, similar, unitsIn } from '@/lib/db/search';

const ID = /^[A-Za-z0-9-]{1,40}$/;
/** ?ids=a,b,c for cards; ?id=a for one full page of data; ?building=b for the units in a building. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const d = await db();
  const building = q.get('building'), id = q.get('id');
  if (building && ID.test(building)) return Response.json({ items: await unitsIn(d, building) });
  if (id && ID.test(id)) {
    const [listing] = await getListings(d, [id]);
    if (!listing) return Response.json({ error: 'This home is no longer listed.' }, { status: 404 });
    const [near, cost] = await Promise.all([similar(d, listing), costConfig(d)]);
    return Response.json({ listing, similar: near, cost, area: areas.find((a) => a.id === listing.areaId) ?? null });
  }
  const ids = (q.get('ids') ?? '').split(',').filter((x) => ID.test(x)).slice(0, 60);
  return Response.json({ items: ids.length ? await getListings(d, ids) : [] });
}
