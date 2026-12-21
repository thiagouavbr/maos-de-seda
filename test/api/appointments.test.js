import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import * as schema from '../../src/db/schema.js';
import { createApp } from '../../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../../drizzle');

async function registerAndLogin(baseUrl, { name, email, phone, password }) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, phone, password }),
  });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const body = await res.json();
  return { user: body.user, cookie };
}

describe('Phase 1: Services, Roles & Appointments API', () => {
  let pglite;
  let db;
  let server;
  let baseUrl;

  before(async () => {
    pglite = new PGlite();
    db = drizzle(pglite, { schema });
    await migrate(db, { migrationsFolder });

    const app = createApp({ db, rateLimitOptions: { max: 100 } });
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pglite.close();
  });

  it('supports service creation, appointment booking, conflict detection, and status updates', async () => {
    const prof = await registerAndLogin(baseUrl, {
      name: 'Camila Manicure',
      email: 'camila@maosdeseda.com',
      phone: '11988887777',
      password: 'password123',
    });
    await db.update(schema.users).set({ role: 'professional' }).where(eq(schema.users.id, prof.user.id));
    const profLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'camila@maosdeseda.com', password: 'password123' }),
    });
    prof.cookie = profLoginRes.headers.get('set-cookie').split(';')[0];

    const client = await registerAndLogin(baseUrl, {
      name: 'Juliana Cliente',
      email: 'juliana@example.com',
      phone: '11977776666',
      password: 'password123',
    });

    const svcRes = await fetch(`${baseUrl}/api/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prof.cookie },
      body: JSON.stringify({
        name: 'Manicure + Esmaltação em Gel',
        description: 'Cutilagem completa e esmaltação em gel',
        durationMinutes: 60,
        priceCents: 8500,
      }),
    });
    assert.equal(svcRes.status, 201);
    const { service } = await svcRes.json();

    const profsRes = await fetch(`${baseUrl}/api/users/professionals`, {
      headers: { Cookie: client.cookie },
    });
    assert.equal(profsRes.status, 200);
    const { professionals } = await profsRes.json();
    assert.equal(professionals.length, 1);

    const startsAt = '2026-12-20T14:00:00.000Z';
    const apptRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: client.cookie },
      body: JSON.stringify({
        serviceId: service.id,
        professionalId: prof.user.id,
        startsAt,
        notes: 'Cor nude rosado',
      }),
    });
    assert.equal(apptRes.status, 201);
    const { appointment } = await apptRes.json();

    const conflictRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: client.cookie },
      body: JSON.stringify({
        serviceId: service.id,
        professionalId: prof.user.id,
        startsAt: '2026-12-20T14:30:00.000Z',
      }),
    });
    assert.equal(conflictRes.status, 409);

    const confirmRes = await fetch(`${baseUrl}/api/appointments/${appointment.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: prof.cookie },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmedBody = await confirmRes.json();
    assert.equal(confirmedBody.appointment.status, 'confirmed');

    const slotsRes = await fetch(
      `${baseUrl}/api/appointments/slots?professionalId=${prof.user.id}&serviceId=${service.id}&month=2026-12`,
      { headers: { Cookie: client.cookie } }
    );
    assert.equal(slotsRes.status, 200);
    const slotsBody = await slotsRes.json();
    assert.ok(Array.isArray(slotsBody.days['2026-12-22']));
    assert.ok(slotsBody.days['2026-12-22'].includes('09:00'));
  });
});
