/**
 * Central JSON error handler. Never leaks stack traces or secrets in production.
 */
export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  const message = status >= 500 ? 'Internal server error' : err.message || 'Request failed';
  if (status >= 500) {
    console.error('Unhandled server error:', err.message);
  }
  res.status(status).json({ error: message });
}
