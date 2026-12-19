import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { availabilityRules, services, users } from '../db/schema.js';

export function createPublicRouter(db) {
  const router = Router();

  router.get('/professionals/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid professional id' });
      }
      const [prof] = await db
        .select({ id: users.id, name: users.name, role: users.role })
        .from(users)
        .where(eq(users.id, id));

      if (!prof || !['professional', 'admin'].includes(prof.role)) {
        return res.status(404).json({ error: 'Professional not found' });
      }

      const activeServices = await db
        .select()
        .from(services)
        .where(eq(services.active, true))
        .orderBy(asc(services.name));

      const rules = await db
        .select()
        .from(availabilityRules)
        .where(eq(availabilityRules.professionalId, id));

      return res.status(200).json({
        professional: { id: prof.id, name: prof.name },
        services: activeServices,
        availability: rules,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
