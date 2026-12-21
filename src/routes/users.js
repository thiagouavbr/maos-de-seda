import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import { users } from '../db/schema.js';
import { hashPassword } from '../services/auth.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    slug: user.slug,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function normalizeSlug(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function validateBrPhone(phone) {
  if (phone === undefined || phone === null || String(phone).trim() === '') {
    return { valid: true, value: null };
  }
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 11) {
    return { valid: false, error: 'WhatsApp inválido. Informe DDD + número (10 ou 11 dígitos).' };
  }
  return { valid: true, value: digits };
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

  router.post('/', requireRole('admin'), async (req, res, next) => {
    try {
      const { name, email, phone, password, role } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Name is required' });
      }
      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return res.status(400).json({ error: 'Valid email is required' });
      }
      if (!password || typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }
      const targetRole = ['admin', 'professional', 'client'].includes(role) ? role : 'professional';
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail));
      if (existing.length > 0) {
        return res.status(409).json({ error: 'Email already registered' });
      }

      const passwordHash = await hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({
          name: name.trim(),
          email: normalizedEmail,
          phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
          passwordHash,
          role: targetRole,
        })
        .returning();

      return res.status(201).json({ user: sanitizeUser(created) });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/me', requireAuth, async (req, res, next) => {
    try {
      const { name, phone, slug } = req.body || {};
      const updates = {};
      if (typeof name === 'string' && name.trim()) updates.name = name.trim();
      if (phone !== undefined) {
        const checked = validateBrPhone(phone);
        if (!checked.valid) return res.status(400).json({ error: checked.error });
        updates.phone = checked.value;
      }
      if (slug !== undefined) {
        const cleanSlug = normalizeSlug(slug);
        if (cleanSlug) {
          const taken = await db.select({ id: users.id }).from(users).where(eq(users.slug, cleanSlug));
          if (taken.length > 0 && taken[0].id !== req.user.id) {
            return res.status(409).json({ error: 'Este link já está em uso por outra profissional.' });
          }
        }
        updates.slug = cleanSlug;
      }
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'Nothing to update' });
      }
      const [updated] = await db.update(users).set(updates).where(eq(users.id, req.user.id)).returning();
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.status(200).json({ user: sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }
      const { name, phone, slug } = req.body || {};
      const updates = {};
      if (typeof name === 'string' && name.trim()) updates.name = name.trim();
      if (phone !== undefined) {
        const checked = validateBrPhone(phone);
        if (!checked.valid) return res.status(400).json({ error: checked.error });
        updates.phone = checked.value;
      }
      if (slug !== undefined) {
        const cleanSlug = normalizeSlug(slug);
        if (cleanSlug) {
          const taken = await db.select({ id: users.id }).from(users).where(eq(users.slug, cleanSlug));
          if (taken.length > 0 && taken[0].id !== req.user.id) {
            return res.status(409).json({ error: 'Este link já está em uso por outra profissional.' });
          }
        }
        updates.slug = cleanSlug;
      }
      const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.status(200).json({ user: sanitizeUser(updated) });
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

  router.delete('/:id', requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }
      if (id === req.user.id) {
        return res.status(400).json({ error: 'Cannot delete your own admin account' });
      }
      const [deleted] = await db.delete(users).where(eq(users.id, id)).returning();
      if (!deleted) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.status(200).json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
