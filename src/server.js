import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createPool, createDb } from './db/index.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let pool = null;
let pglite = null;
let db;

if (!config.isProduction && process.env.USE_PGLITE === 'true') {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const schema = await import('./db/schema.js');

  pglite = new PGlite();
  db = drizzle(pglite, { schema });
  await migrate(db, { migrationsFolder: path.resolve(__dirname, '../drizzle') });

  const { seedDatabase } = await import('../scripts/db-seed.js');
  await seedDatabase(db);
  console.log('Running in local dev mode with in-memory PGlite + seeded users.');
} else {
  pool = createPool();
  db = createDb(pool);
}

const app = createApp({ db });

const server = app.listen(config.port, () => {
  console.log(`Mãos de Seda server listening on port ${config.port} (${config.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    if (pool) await pool.end();
    if (pglite) await pglite.close();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
