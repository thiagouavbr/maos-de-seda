import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { createPool, createDb } from '../src/db/index.js';
import { users, services, products, availabilityRules } from '../src/db/schema.js';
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
    slug: 'camila',
    password: 'manicure123',
    role: 'professional',
  },
  {
    name: 'Beatriz Nail Designer',
    email: 'beatriz@maosdeseda.com',
    phone: '11999990004',
    slug: 'beatriz',
    password: 'manicure123',
    role: 'professional',
  },
  {
    name: 'Larissa Spa dos Pés',
    email: 'larissa@maosdeseda.com',
    phone: '11999990005',
    slug: 'larissa',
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
    durationMinutes: 45,
    priceCents: 5500,
    isPackage: false,
  },
  {
    name: 'Pedicure + Spa dos Pés',
    description: 'Cutilagem, esfoliação, hidratação e esmaltação',
    imageUrl: '/hero-banner.jpg',
    durationMinutes: 60,
    priceCents: 7500,
    isPackage: false,
  },
  {
    name: 'Combo Pé + Mão',
    description: 'Pacote completo de manicure e pedicure',
    imageUrl: '/hero-banner.jpg',
    durationMinutes: 90,
    priceCents: 11500,
    isPackage: true,
  },
  {
    name: 'Esmaltação em Gel',
    description: 'Secagem em cabine LED com brilho duradouro',
    imageUrl: '/esmalte.jpg',
    durationMinutes: 30,
    priceCents: 6500,
    isPackage: false,
  },
  {
    name: 'Troca Rápida de Esmalte',
    description: 'Remoção e nova esmaltação sem cutilagem',
    imageUrl: '/esmalte.jpg',
    durationMinutes: 20,
    priceCents: 3000,
    isPackage: false,
  },
  {
    name: 'Alongamento em Gel',
    description: 'Alongamento natural com acabamento fino',
    imageUrl: '/hero-banner.jpg',
    durationMinutes: 90,
    priceCents: 16000,
    isPackage: false,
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
        slug: u.slug ?? null,
        passwordHash: await hashPassword(u.password),
        role: u.role,
      });
    }
  }

  const existingServices = await db.select({ id: services.id }).from(services);
  if (existingServices.length < 3) {
    for (const s of SEED_SERVICES) {
      const dup = existingServices.some((e) => e.name === s.name);
      if (!dup) await db.insert(services).values(s);
    }
  }

  const [camila] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'camila@maosdeseda.com'));
  const [beatriz] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'beatriz@maosdeseda.com'));
  const [larissa] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'larissa@maosdeseda.com'));

  const existingProducts = await db.select({ id: products.id }).from(products);
  if (existingProducts.length < 3) {
    await db.insert(products).values([
      {
        professionalId: beatriz?.id ?? camila?.id ?? null,
        name: 'Óleo de Cutícula Hidratante',
        description: 'Óleo nutritivo com vitamina E e amêndoas',
        imageUrl: '/esmalte.jpg',
        priceCents: 2400,
        stock: 12,
      },
      {
        professionalId: beatriz?.id ?? camila?.id ?? null,
        name: 'Base Fortalecedora',
        description: 'Tratamento para unhas fracas e quebradiças',
        imageUrl: '/esmalte.jpg',
        priceCents: 1900,
        stock: 8,
      },
      {
        professionalId: larissa?.id ?? camila?.id ?? null,
        name: 'Creme Hidratante para Mãos e Pés',
        description: 'Toque seco com ureia e manteiga de karité',
        imageUrl: '/logo.jpg',
        priceCents: 3500,
        stock: 10,
      },
      {
        professionalId: larissa?.id ?? camila?.id ?? null,
        name: 'Lixa Bloco Polidora Extra',
        description: 'Acabamento acetinado sem agredir a lâmina',
        imageUrl: '/lixa.jpg',
        priceCents: 1600,
        stock: 20,
      },
    ]);
  }

  if (beatriz) {
    const beatrizRules = await db
      .select({ id: availabilityRules.id })
      .from(availabilityRules)
      .where(eq(availabilityRules.professionalId, beatriz.id));
    if (beatrizRules.length === 0) {
      await db.insert(availabilityRules).values([
        { professionalId: beatriz.id, dayOfWeek: 2, startTime: '09:00', endTime: '18:00', isAvailable: true },
        { professionalId: beatriz.id, dayOfWeek: 3, startTime: '09:00', endTime: '18:00', isAvailable: true },
        { professionalId: beatriz.id, dayOfWeek: 4, startTime: '09:00', endTime: '18:00', isAvailable: true },
        { professionalId: beatriz.id, dayOfWeek: 5, startTime: '09:00', endTime: '18:00', isAvailable: true },
        { professionalId: beatriz.id, dayOfWeek: 6, startTime: '09:00', endTime: '14:00', isAvailable: true },
      ]);
    }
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
