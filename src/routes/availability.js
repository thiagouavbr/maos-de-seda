import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { availabilityRules } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function createAvailabilityRouter(db) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const profId = req.query.professionalId ? Number(req.query.professionalId) : req.user.id;
      if (!Number.isInteger(profId) || profId <= 0) {
        return res.status(400).json({ error: 'Invalid professionalId' });
      }
      const rows = await db
        .select()
        .from(availabilityRules)
        .where(eq(availabilityRules.professionalId, profId))
        .orderBy(asc(availabilityRules.id));
      return res.status(200).json({ rules: rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const { professionalId, dayOfWeek, specificDate, startTime, endTime, isAvailable } = req.body || {};
      const targetProfId =
        req.user.role === 'admin' && professionalId ? Number(professionalId) : req.user.id;

      if (!TIME_RE.test(startTime || '') || !TIME_RE.test(endTime || '')) {
        return res.status(400).json({ error: 'startTime and endTime must be HH:MM' });
      }
      if (startTime >= endTime) {
        return res.status(400).json({ error: 'startTime must be before endTime' });
      }

      const hasDay = dayOfWeek !== undefined && dayOfWeek !== null && dayOfWeek !== '';
      const hasDate = typeof specificDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(specificDate);

      if (!hasDay && !hasDate) {
        return res.status(400).json({ error: 'Provide either dayOfWeek (0-6) or specificDate (YYYY-MM-DD)' });
      }

      const [created] = await db
        .insert(availabilityRules)
        .values({
          professionalId: targetProfId,
          dayOfWeek: hasDay ? Number(dayOfWeek) : null,
          specificDate: hasDate ? specificDate : null,
          startTime,
          endTime,
          isAvailable: isAvailable !== false,
        })
        .returning();

      return res.status(201).json({ rule: created });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid rule id' });
      }
      const [existing] = await db.select().from(availabilityRules).where(eq(availabilityRules.id, id));
      if (!existing) {
        return res.status(404).json({ error: 'Rule not found' });
      }
      if (req.user.role !== 'admin' && existing.professionalId !== req.user.id) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      await db.delete(availabilityRules).where(eq(availabilityRules.id, id));
      return res.status(200).json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
