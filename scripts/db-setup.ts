// Creates the tables and loads the real projects in the Postgres named by DATABASE_URL. Safe to run
// again: it refreshes real projects from data/, takes out made-up homes, and never touches enquiries or real listings.
// `npm run build` runs it with --if-set, so connecting a database and deploying is all the set-up there is.
import { schemaFor, connect, loadProjects, migrate, loadBasics } from '../src/lib/db/connect';

async function main() {
  // Creating tables needs a direct connection. Neon and Vercel give one next to the pooled one.
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    if (!process.argv.includes('--if-set')) throw new Error('Set DATABASE_URL first. Without it the app uses its embedded database, which needs no setup and keeps nothing.');
    console.log('No DATABASE_URL: the site will use its embedded database. Enquiries are not kept after a restart.');
  } else {
    const db = await connect({ url });
    try {
      const others = await db.query<{ name: string }>(`select schemaname || '.' || tablename as name from pg_tables where schemaname not in ('pg_catalog', 'information_schema', 'konu', 'konu_preview') and tablename <> 'spatial_ref_sys' order by 1 limit 40`);
      if (others.length) console.log(`This database also holds ${others.map((x) => x.name).join(', ')}. They are left alone.`);
      await migrate(db);
      const projects = await loadProjects(db);
      await loadBasics(db);
      console.log(`Database ready in schema ${schemaFor()}: ${projects} real projects.`);
    } finally { await db.close(); }
  }
}
main().catch((error) => { console.error('Database set-up failed.', error); process.exit(1); });
