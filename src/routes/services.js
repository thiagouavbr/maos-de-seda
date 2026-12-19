import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { services } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export function createServicesRouter(db) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const includeInactive = req.query.all === 'true' && (req.user.role === 'admin' || req.user.role === 'professional');
      const rows = includeInactive
        ? await db.select().from(services).orderBy(asc(services.name))
        : await db.select().from(services).where(eq(services.active, true)).orderBy(asc(services.name));
      return res.status(200).json({ services: rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const { name, description, imageUrl, durationMinutes, priceCents, isPackage } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Service name is required' });
      }
      const duration = Number(durationMinutes ?? 60);
      const price = Number(priceCents);
      if (!Number.isInteger(duration) || duration <= 0) {
        return res.status(400).json({ error: 'Duration must be a positive integer (minutes)' });
      }
      if (!Number.isInteger(price) || price < 0) {
        return res.status(400).json({ error: 'Price must be a non-negative integer (cents)' });
      }

      const [created] = await db
        .insert(services)
        .values({
          name: name.trim(),
          description: typeof description === 'string' && description.trim() ? description.trim() : null,
          imageUrl: typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null,
          durationMinutes: duration,
          priceCents: price,
          isPackage: Boolean(isPackage),
          active: true,
        })
        .returning();

      return res.status(201).json({ service: created });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid service id' });
      }

      const { name, description, durationMinutes, priceCents, active } = req.body || {};
      const updates = {};
      if (typeof name === 'string' && name.trim()) updates.name = name.trim();
      if (description !== undefined) updates.description = typeof description === 'string' && description.trim() ? description.trim() : null;
      if (durationMinutes !== undefined) {
        const d = Number(durationMinutes);
        if (!Number.isInteger(d) || d <= 0) {
          return res.status(400).json({ error: 'Duration must be a positive integer' });
        }
        updates.durationMinutes = d;
      }
      if (priceCents !== undefined) {
        const p = Number(priceCents);
        if (!Number.isInteger(p) || p < 0) {
          return res.status(400).json({ error: 'Price must be a non-negative integer' });
        }
        updates.priceCents = p;
      }
      if (typeof active === 'boolean') updates.active = active;

      const [updated] = await db.update(services).set(updates).where(eq(services.id, id)).returning();
      if (!updated) {
        return res.status(404).json({ error: 'Service not found' });
      }
      return res.status(200).json({ service: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
