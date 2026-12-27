import * as ask from '@/server/ask';
import * as enquiries from '@/server/enquiries';
import * as land from '@/server/land';
import * as listings from '@/server/listings';
import * as projects from '@/server/projects';
import * as search from '@/server/search';

// One route for the whole API, so it deploys as one server function. Small hosting plans limit how many there can be.
type Handler = (request: Request) => Promise<Response> | Response;
const GETS: Record<string, Handler> = { search: search.GET, listings: listings.GET, projects: projects.GET, land: land.GET }, POSTS: Record<string, Handler> = { ask: ask.POST, enquiries: enquiries.POST };
type Context = { params: Promise<{ name: string }> };
async function run(table: Record<string, Handler>, other: Record<string, Handler>, request: Request, { params }: Context) {
  const { name } = await params;
  if (Object.hasOwn(table, name)) return table[name]!(request);
  return Response.json({ error: 'Not available' }, { status: Object.hasOwn(other, name) ? 405 : 404 });
}
export const GET = (request: Request, context: Context) => run(GETS, POSTS, request, context);
export const POST = (request: Request, context: Context) => run(POSTS, GETS, request, context);
