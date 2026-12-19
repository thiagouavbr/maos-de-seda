import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';
import { config } from '../config.js';

const { Pool } = pg;

export function createPool(connectionString = config.databaseUrl, ssl = config.databaseSsl) {
  const needsSsl = ssl || connectionString.includes('sslmode=require') || connectionString.includes('neon.tech');
  return new Pool({
    connectionString,
    ssl: needsSsl ? { rejectUnauthorized: false } : false,
  });
}

export function createDb(pool) {
  return drizzle(pool, { schema });
}
