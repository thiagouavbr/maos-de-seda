import { Router } from 'express';
import { sql } from 'drizzle-orm';

export function createHealthRouter(db) {
  const router = Router();

  router.get('/healthz', async (_req, res) => {
    try {
      await db.execute(sql`SELECT 1`);
      return res.status(200).json({ status: 'ok' });
    } catch {
      return res.status(503).json({ status: 'error' });
    }
  });

  return router;
}
