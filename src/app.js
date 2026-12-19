import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.js';
import { securityHeaders, requireJsonContentType } from './middleware/security.js';
import { attachSession } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createServicesRouter } from './routes/services.js';
import { createUsersRouter } from './routes/users.js';
import { createAppointmentsRouter } from './routes/appointments.js';
import { createAvailabilityRouter } from './routes/availability.js';
import { createProductsRouter } from './routes/products.js';
import { createPublicRouter } from './routes/public.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultWebDist = path.resolve(__dirname, '../web/dist');

export function createApp({ db, webDistPath = defaultWebDist, rateLimitOptions } = {}) {
  const app = express();

  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));
  app.use(attachSession);

  app.use(createHealthRouter(db));

  app.use('/api', requireJsonContentType);
  app.use('/api/auth', createAuthRouter(db, { rateLimitOptions }));
  app.use('/api/services', createServicesRouter(db));
  app.use('/api/users', createUsersRouter(db));
  app.use('/api/appointments', createAppointmentsRouter(db));
  app.use('/api/availability', createAvailabilityRouter(db));
  app.use('/api/products', createProductsRouter(db));
  app.use('/api/public', createPublicRouter(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (fs.existsSync(webDistPath)) {
    app.use(express.static(webDistPath));
    app.get(/^(?!\/(?:api|healthz)(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
