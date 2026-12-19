import { config } from '../config.js';
import { parseCookies, verifySessionToken } from '../services/auth.js';

/**
 * Attach `req.user` if a valid session cookie is present.
 */
export function attachSession(req, _res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[config.sessionCookieName];
  const session = verifySessionToken(token);
  if (session && session.userId) {
    req.user = {
      id: session.userId,
      role: session.role,
    };
  }
  next();
}

/**
 * Require an authenticated user.
 */
export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  return next();
}

/**
 * Require one of the specified roles.
 */
export function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return next();
  };
}
