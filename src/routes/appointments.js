import { Router } from 'express';
import { and, asc, eq, gt, lt, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { appointments, availabilityRules, services, users } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

const VALID_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function createAppointmentsRouter(db) {
  const router = Router();

  router.get('/slots', requireAuth, async (req, res, next) => {
    try {
      const profId = Number(req.query.professionalId);
      const svcId = Number(req.query.serviceId);
      const month = String(req.query.month || '');

      if (!Number.isInteger(profId) || profId <= 0) {
        return res.status(400).json({ error: 'Valid professionalId is required' });
      }
      if (!Number.isInteger(svcId) || svcId <= 0) {
        return res.status(400).json({ error: 'Valid serviceId is required' });
      }
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({ error: 'month must be YYYY-MM' });
      }

      const [service] = await db.select().from(services).where(eq(services.id, svcId));
      if (!service || !service.active) {
        return res.status(404).json({ error: 'Active service not found' });
      }

      const [year, mon] = month.split('-').map(Number);
      const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();
      const monthStart = new Date(Date.UTC(year, mon - 1, 1, 0, 0, 0));
      const monthEnd = new Date(Date.UTC(year, mon, 1, 0, 0, 0));

      const rules = await db
        .select()
        .from(availabilityRules)
        .where(eq(availabilityRules.professionalId, profId));

      const existing = await db
        .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
        .from(appointments)
        .where(
          and(
            eq(appointments.professionalId, profId),
            ne(appointments.status, 'cancelled'),
            lt(appointments.startsAt, monthEnd),
            gt(appointments.endsAt, monthStart)
          )
        );

      const todayStr = new Date().toISOString().slice(0, 10);
      const duration = service.durationMinutes;
      const days = {};

      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${month}-${String(d).padStart(2, '0')}`;
        if (dateStr < todayStr) {
          days[dateStr] = [];
          continue;
        }

        const dow = new Date(Date.UTC(year, mon - 1, d)).getUTCDay();
        let windows;
        if (rules.length === 0) {
          windows = [{ startTime: '08:00', endTime: '20:00' }];
        } else {
          const dateRules = rules.filter((r) => r.specificDate === dateStr);
          const applicable =
            dateRules.length > 0
              ? dateRules
              : rules.filter((r) => r.dayOfWeek === dow && !r.specificDate);
          windows = applicable.filter((r) => r.isAvailable);
        }

        const slots = [];
        for (const w of windows) {
          const winStart = timeToMinutes(w.startTime);
          const winEnd = timeToMinutes(w.endTime);
          for (let t = winStart; t + duration <= winEnd; t += duration) {
            const slotStart = new Date(`${dateStr}T${minutesToTime(t)}:00.000Z`);
            const slotEnd = new Date(slotStart.getTime() + duration * 60 * 1000);
            const hasConflict = existing.some(
              (a) => a.startsAt < slotEnd && a.endsAt > slotStart
            );
            if (!hasConflict) {
              slots.push(minutesToTime(t));
            }
          }
        }
        days[dateStr] = [...new Set(slots)].sort();
      }

      return res.status(200).json({ days });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const conditions = [];
      if (req.user.role === 'client') {
        conditions.push(eq(appointments.clientId, req.user.id));
      } else if (req.user.role === 'professional') {
        conditions.push(eq(appointments.professionalId, req.user.id));
      }
      if (req.query.status && VALID_STATUSES.includes(String(req.query.status))) {
        conditions.push(eq(appointments.status, String(req.query.status)));
      }

      const professionalUser = alias(users, 'professional');
      const rows = await db
        .select({
          id: appointments.id,
          clientId: appointments.clientId,
          professionalId: appointments.professionalId,
          serviceId: appointments.serviceId,
          startsAt: appointments.startsAt,
          endsAt: appointments.endsAt,
          status: appointments.status,
          notes: appointments.notes,
          createdAt: appointments.createdAt,
          serviceName: services.name,
          servicePriceCents: services.priceCents,
          serviceDurationMinutes: services.durationMinutes,
          clientName: users.name,
          clientPhone: users.phone,
          professionalName: professionalUser.name,
          professionalPhone: professionalUser.phone,
        })
        .from(appointments)
        .innerJoin(services, eq(appointments.serviceId, services.id))
        .innerJoin(users, eq(appointments.clientId, users.id))
        .innerJoin(professionalUser, eq(appointments.professionalId, professionalUser.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(appointments.startsAt));

      return res.status(200).json({ appointments: rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, async (req, res, next) => {
    try {
      const { serviceId, professionalId, startsAt, notes, clientId: requestedClientId } = req.body || {};
      const svcId = Number(serviceId);
      const profId = Number(professionalId);
      const start = new Date(startsAt);

      if (!Number.isInteger(svcId) || svcId <= 0) {
        return res.status(400).json({ error: 'Valid serviceId is required' });
      }
      if (!Number.isInteger(profId) || profId <= 0) {
        return res.status(400).json({ error: 'Valid professionalId is required' });
      }
      if (Number.isNaN(start.getTime())) {
        return res.status(400).json({ error: 'Valid startsAt ISO date is required' });
      }

      const [service] = await db.select().from(services).where(eq(services.id, svcId));
      if (!service || !service.active) {
        return res.status(404).json({ error: 'Active service not found' });
      }

      const [professional] = await db.select().from(users).where(eq(users.id, profId));
      if (!professional || !['professional', 'admin'].includes(professional.role)) {
        return res.status(404).json({ error: 'Professional not found' });
      }

      const targetClientId =
        req.user.role === 'client' ? req.user.id : Number(requestedClientId || req.user.id);
      const end = new Date(start.getTime() + service.durationMinutes * 60 * 1000);

      // Check professional availability rules if any are configured
      const rules = await db
        .select()
        .from(availabilityRules)
        .where(eq(availabilityRules.professionalId, profId));

      if (rules.length > 0) {
        const dateStr = start.toISOString().slice(0, 10);
        const dow = start.getUTCDay();
        const startHHMM = start.toISOString().slice(11, 16);
        const endHHMM = end.toISOString().slice(11, 16);

        const dateRules = rules.filter((r) => r.specificDate === dateStr);
        const applicable = dateRules.length > 0 ? dateRules : rules.filter((r) => r.dayOfWeek === dow && !r.specificDate);

        const fits = applicable.some(
          (r) => r.isAvailable && r.startTime <= startHHMM && r.endTime >= endHHMM
        );
        if (!fits) {
          return res.status(409).json({ error: 'Horário fora da disponibilidade da profissional' });
        }
      }

      const conflicts = await db
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.professionalId, profId),
            ne(appointments.status, 'cancelled'),
            lt(appointments.startsAt, end),
            gt(appointments.endsAt, start)
          )
        );

      if (conflicts.length > 0) {
        return res.status(409).json({ error: 'Horário indisponível para esta profissional' });
      }

      const [created] = await db
        .insert(appointments)
        .values({
          clientId: targetClientId,
          professionalId: profId,
          serviceId: svcId,
          startsAt: start,
          endsAt: end,
          status: 'pending',
          notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
        })
        .returning();

      return res.status(201).json({ appointment: created });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', requireAuth, async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid appointment id' });
      }

      const [existing] = await db.select().from(appointments).where(eq(appointments.id, id));
      if (!existing) {
        return res.status(404).json({ error: 'Appointment not found' });
      }

      const isOwner = existing.clientId === req.user.id || existing.professionalId === req.user.id;
      if (req.user.role !== 'admin' && !isOwner) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const { status, notes } = req.body || {};
      const updates = { updatedAt: new Date() };

      if (status !== undefined) {
        if (!VALID_STATUSES.includes(status)) {
          return res.status(400).json({ error: 'Invalid status' });
        }
        if (req.user.role === 'client' && status !== 'cancelled') {
          return res.status(403).json({ error: 'Clients can only cancel appointments' });
        }
        updates.status = status;
      }

      if (notes !== undefined) {
        updates.notes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;
      }

      const [updated] = await db
        .update(appointments)
        .set(updates)
        .where(eq(appointments.id, id))
        .returning();

      return res.status(200).json({ appointment: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
