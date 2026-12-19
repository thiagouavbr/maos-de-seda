import 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createPool, createDb } from '../src/db/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../drizzle');

export async function runMigrations(db) {
  await migrate(db, { migrationsFolder });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const pool = createPool();
  const db = createDb(pool);
  try {
    console.log('Running database migrations...');
    await runMigrations(db);
    console.log('Database migrations completed.');
  } finally {
    await pool.end();
  }
}
