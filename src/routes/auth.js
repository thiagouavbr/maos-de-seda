import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema.js';
import { config } from '../config.js';
import { hashPassword, verifyPassword, signSessionToken } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

function setSessionCookie(res, user) {
  const token = signSessionToken({ userId: user.id, role: user.role });
  res.cookie(config.sessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    maxAge: config.sessionTtlSeconds * 1000,
    path: '/',
  });
}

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

export function createAuthRouter(db, { rateLimitOptions } = {}) {
  const router = Router();
  const authLimiter = createRateLimiter(rateLimitOptions);

  router.post('/register', authLimiter, async (req, res, next) => {
    try {
      const { name, email, phone, password } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Name is required' });
      }
      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return res.status(400).json({ error: 'Valid email is required' });
      }
      if (!password || typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }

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
          role: 'client',
        })
        .returning();

      setSessionCookie(res, created);
      return res.status(201).json({ user: sanitizeUser(created) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail));
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      setSessionCookie(res, user);
      return res.status(200).json({ user: sanitizeUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(config.sessionCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      path: '/',
    });
    return res.status(200).json({ ok: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.user.id));
      if (!user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      return res.status(200).json({ user: sanitizeUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
