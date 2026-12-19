import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { createPool, createDb } from '../src/db/index.js';
import { users, services, products } from '../src/db/schema.js';
import { hashPassword } from '../src/services/auth.js';

const SEED_USERS = [
  {
    name: 'Admin Mãos de Seda',
    email: 'admin@maosdeseda.com',
    phone: '11999990001',
    password: 'admin1234',
    role: 'admin',
  },
  {
    name: 'Camila Manicure',
    email: 'camila@maosdeseda.com',
    phone: '11999990002',
    password: 'manicure123',
    role: 'professional',
  },
  {
    name: 'Juliana Cliente',
    email: 'cliente@maosdeseda.com',
    phone: '11999990003',
    password: 'cliente123',
    role: 'client',
  },
];

const SEED_SERVICES = [
  {
    name: 'Manicure Completa',
    description: 'Cutilagem e esmaltação tradicional',
    imageUrl: '/hero-banner.jpg',
    durationMinutes: 60,
    priceCents: 5500,
  },
  {
    name: 'Pedicure + Spa dos Pés',
    description: 'Cutilagem, esfoliação, hidratação e esmaltação',
    imageUrl: '/hero-banner.jpg',
    durationMinutes: 75,
    priceCents: 7500,
  },
];

export async function seedDatabase(db) {
  for (const u of SEED_USERS) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, u.email));
    if (existing.length === 0) {
      await db.insert(users).values({
        name: u.name,
        email: u.email,
        phone: u.phone,
        passwordHash: await hashPassword(u.password),
        role: u.role,
      });
    }
  }

  const existingServices = await db.select({ id: services.id }).from(services);
  if (existingServices.length === 0) {
    await db.insert(services).values(SEED_SERVICES);
  }

  const existingProducts = await db.select({ id: products.id }).from(products);
  if (existingProducts.length === 0) {
    const [camila] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'camila@maosdeseda.com'));
    await db.insert(products).values([
      {
        professionalId: camila?.id ?? null,
        name: 'Esmalte Risqué Nude',
        description: 'Esmalte cremoso longa duração',
        imageUrl: '/esmalte.jpg',
        priceCents: 1200,
        stock: 15,
      },
      {
        professionalId: camila?.id ?? null,
        name: 'Lixa Polidora Profissional',
        description: 'Lixa 4 faces para brilho natural',
        imageUrl: '/lixa.jpg',
        priceCents: 1800,
        stock: 10,
      },
    ]);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const pool = createPool();
  const db = createDb(pool);
  try {
    await seedDatabase(db);
    console.log('Seed completed.');
  } finally {
    await pool.end();
  }
}
