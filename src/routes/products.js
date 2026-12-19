import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { products, productReservations, users } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export function createProductsRouter(db) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const includeInactive = req.query.all === 'true' && (req.user.role === 'admin' || req.user.role === 'professional');
      const profId = req.query.professionalId ? Number(req.query.professionalId) : null;
      const conditions = [];
      if (!includeInactive) conditions.push(eq(products.active, true));
      if (profId && Number.isInteger(profId)) conditions.push(eq(products.professionalId, profId));

      const rows = await db
        .select()
        .from(products)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(products.name));
      return res.status(200).json({ products: rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const { name, description, imageUrl, priceCents, stock, professionalId } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Product name is required' });
      }
      const price = Number(priceCents);
      const qty = Number(stock ?? 0);
      if (!Number.isInteger(price) || price < 0) {
        return res.status(400).json({ error: 'Price must be a non-negative integer (cents)' });
      }
      if (!Number.isInteger(qty) || qty < 0) {
        return res.status(400).json({ error: 'Stock must be a non-negative integer' });
      }

      const targetProfId =
        req.user.role === 'admin' && professionalId ? Number(professionalId) : req.user.id;
      const [created] = await db
        .insert(products)
        .values({
          professionalId: targetProfId,
          name: name.trim(),
          description: typeof description === 'string' && description.trim() ? description.trim() : null,
          imageUrl: typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null,
          priceCents: price,
          stock: qty,
          active: true,
        })
        .returning();

      return res.status(201).json({ product: created });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', requireRole('admin', 'professional'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product id' });
      }
      const { active, stock, priceCents } = req.body || {};
      const updates = {};
      if (typeof active === 'boolean') updates.active = active;
      if (stock !== undefined) updates.stock = Number(stock);
      if (priceCents !== undefined) updates.priceCents = Number(priceCents);

      const [updated] = await db.update(products).set(updates).where(eq(products.id, id)).returning();
      if (!updated) {
        return res.status(404).json({ error: 'Product not found' });
      }
      return res.status(200).json({ product: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/reservations', requireAuth, async (req, res, next) => {
    try {
      const isStaff = req.user.role === 'admin' || req.user.role === 'professional';
      const query = db
        .select({
          id: productReservations.id,
          clientId: productReservations.clientId,
          productId: productReservations.productId,
          quantity: productReservations.quantity,
          totalCents: productReservations.totalCents,
          status: productReservations.status,
          notes: productReservations.notes,
          createdAt: productReservations.createdAt,
          productName: products.name,
          clientName: users.name,
        })
        .from(productReservations)
        .innerJoin(products, eq(productReservations.productId, products.id))
        .innerJoin(users, eq(productReservations.clientId, users.id));

      const rows = isStaff
        ? await query.orderBy(desc(productReservations.createdAt))
        : await query.where(eq(productReservations.clientId, req.user.id)).orderBy(desc(productReservations.createdAt));

      return res.status(200).json({ reservations: rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/reservations', requireAuth, async (req, res, next) => {
    try {
      const { productId, quantity, notes } = req.body || {};
      const prodId = Number(productId);
      const qty = Number(quantity ?? 1);
      if (!Number.isInteger(prodId) || prodId <= 0) {
        return res.status(400).json({ error: 'Valid productId is required' });
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Quantity must be a positive integer' });
      }

      const [product] = await db.select().from(products).where(eq(products.id, prodId));
      if (!product || !product.active) {
        return res.status(404).json({ error: 'Active product not found' });
      }
      if (product.stock < qty) {
        return res.status(409).json({ error: 'Estoque insuficiente para este produto' });
      }

      await db
        .update(products)
        .set({ stock: sql`${products.stock} - ${qty}` })
        .where(eq(products.id, prodId));

      const [created] = await db
        .insert(productReservations)
        .values({
          clientId: req.user.id,
          productId: prodId,
          quantity: qty,
          totalCents: product.priceCents * qty,
          status: 'reserved',
          notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
        })
        .returning();

      return res.status(201).json({ reservation: created });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/reservations/:id', requireAuth, async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body || {};
      if (!['reserved', 'paid', 'cancelled'].includes(status)) {
        return res.status(400).json({ error: 'Invalid reservation status' });
      }

      const [existing] = await db.select().from(productReservations).where(eq(productReservations.id, id));
      if (!existing) {
        return res.status(404).json({ error: 'Reservation not found' });
      }

      const isStaff = req.user.role === 'admin' || req.user.role === 'professional';
      if (!isStaff && (existing.clientId !== req.user.id || status !== 'cancelled')) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      if (status === 'cancelled' && existing.status !== 'cancelled') {
        await db
          .update(products)
          .set({ stock: sql`${products.stock} + ${existing.quantity}` })
          .where(eq(products.id, existing.productId));
      }

      const [updated] = await db
        .update(productReservations)
        .set({ status })
        .where(eq(productReservations.id, id))
        .returning();

      return res.status(200).json({ reservation: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
