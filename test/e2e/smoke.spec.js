import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../../src/db/schema.js';
import { createApp } from '../../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../../drizzle');

test('smoke: loads app, registers user, and shows authenticated shell', async ({ page }) => {
  const pglite = new PGlite();
  const db = drizzle(pglite, { schema });
  await migrate(db, { migrationsFolder });

  const app = createApp({ db, rateLimitOptions: { max: 100 } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await page.goto(baseUrl);
    await expect(page.getByRole('heading', { name: 'Mãos de Seda' })).toBeVisible();

    await page.getByRole('button', { name: 'Criar conta' }).click();
    await page.getByLabel('Nome completo').fill('Ana Paula');
    await page.getByLabel('E-mail').fill('ana@example.com');
    await page.getByLabel('Senha').fill('senha1234');
    await page.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(page.getByText('Olá, Ana Paula')).toBeVisible();
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pglite.close();
  }
});
