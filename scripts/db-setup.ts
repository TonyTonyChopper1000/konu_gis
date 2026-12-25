// Creates the tables and loads the demo rows in the Postgres named by DATABASE_URL. Safe to run twice.
import { connect, migrate, seed } from '../src/lib/db/connect';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL first. Without it the app uses its embedded demo database and needs no setup.');
const db = await connect({ url });
await migrate(db);
await seed(db, Number(process.env.DEMO_LISTINGS ?? 200));
await db.close();
console.log('Tables and demo rows are ready.');
