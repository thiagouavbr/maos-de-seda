import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { users } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function createUsersRouter(db) {
  const router = Router();

  router.get('/professionals', requireAuth, async (_req, res, next) => {
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.role, 'professional'))
        .orderBy(asc(users.name));
      return res.status(200).json({ professionals: rows.map(sanitizeUser) });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireRole('admin'), async (_req, res, next) => {
    try {
      const rows = await db.select().from(users).orderBy(asc(users.name));
      return res.status(200).json({ users: rows.map(sanitizeUser) });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/role', requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { role } = req.body || {};
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }
      if (!['admin', 'professional', 'client'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
      }

      const [updated] = await db.update(users).set({ role }).where(eq(users.id, id)).returning();
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.status(200).json({ user: sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
