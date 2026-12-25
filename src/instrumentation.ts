/** Opens the database when the server starts, so the first visitor does not wait for it. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const { db } = await import('@/lib/db/client');
  void db().catch((error) => console.error('Database did not open:', error));
}
