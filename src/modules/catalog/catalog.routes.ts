import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseOrThrow } from '../../middlewares/validate';
import { authenticate } from '../../middlewares/authenticate';
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from './catalog.service';

const categorySchema = z.object({
  name: z.string().min(1),
  position: z.number().int().optional(),
});

const categoryUpdateSchema = categorySchema.partial();

const productSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  priceCents: z.number().int().positive(),
  available: z.boolean().optional(),
  position: z.number().int().optional(),
});

const productUpdateSchema = productSchema.partial();

const idParamSchema = z.object({ id: z.string().uuid() });

export async function catalogRoutes(app: FastifyInstance) {
  app.get('/categories', { preHandler: authenticate }, async (request, reply) => {
    return reply.send(await listCategories(request.userId));
  });

  app.post('/categories', { preHandler: authenticate }, async (request, reply) => {
    const body = parseOrThrow(categorySchema, request.body);
    return reply.status(201).send(await createCategory(request.userId, body));
  });

  app.patch('/categories/:id', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(categoryUpdateSchema, request.body);
    return reply.send(await updateCategory(request.userId, id, body));
  });

  app.delete('/categories/:id', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    await deleteCategory(request.userId, id);
    return reply.status(204).send();
  });

  app.get('/products', { preHandler: authenticate }, async (request, reply) => {
    return reply.send(await listProducts(request.userId));
  });

  app.post('/products', { preHandler: authenticate }, async (request, reply) => {
    const body = parseOrThrow(productSchema, request.body);
    return reply.status(201).send(await createProduct(request.userId, body));
  });

  app.patch('/products/:id', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(productUpdateSchema, request.body);
    return reply.send(await updateProduct(request.userId, id, body));
  });

  app.delete('/products/:id', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    await deleteProduct(request.userId, id);
    return reply.status(204).send();
  });
}
