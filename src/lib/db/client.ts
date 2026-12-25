import 'server-only';
import { connect, type Db } from './connect';

const store = globalThis as unknown as { konuDb?: Promise<Db> };
/** One database per server process. Supabase when DATABASE_URL is set, otherwise an embedded demo database. */
export function db(): Promise<Db> {
  store.konuDb ??= connect().catch((error) => { store.konuDb = undefined; throw error; });
  return store.konuDb;
}
