const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET environment variable is required in production');
}

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT || 3000),
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true' || isProduction,
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/maos_de_seda',
  databaseSsl: process.env.DATABASE_SSL === 'true' || process.env.DATABASE_SSL === '1',
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-insecure-secret-change-in-production',
  sessionTtlSeconds: Number(process.env.SESSION_TTL_SECONDS || 60 * 60 * 24 * 7),
  sessionCookieName: 'mds_session',
};
