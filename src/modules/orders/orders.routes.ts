import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';
import { parseOrThrow } from '../../middlewares/validate';
import { authenticate } from '../../middlewares/authenticate';
import { getPublicMenu, createPublicOrder, listOrdersForUser, updateOrderStatus } from './orders.service';

const menuQuerySchema = z.object({ code: z.string().min(1) });

const createOrderSchema = z.object({
  tableCode: z.string().min(1),
  notes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive(),
        notes: z.string().max(200).optional(),
      })
    )
    .min(1, 'O pedido precisa de ao menos 1 item'),
});

const idParamSchema = z.object({ id: z.string().uuid() });
const statusUpdateSchema = z.object({ status: z.nativeEnum(OrderStatus) });
const listQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  // Sem isso, um restaurante em operação há meses devolveria todo o histórico de
  // pedidos de uma vez só ao carregar a tela sem filtro de status.
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export async function ordersRoutes(app: FastifyInstance) {
  app.get('/public/menu', async (request, reply) => {
    const query = parseOrThrow(menuQuerySchema, request.query);
    return reply.send(await getPublicMenu(query.code));
  });

  app.post(
    '/public/orders',
    // Rota pública sem autenticação e que dispara uma notificação de WhatsApp pra
    // cozinha a cada pedido — limite mais apertado que o global pra dificultar
    // spam de pedidos falsos.
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = parseOrThrow(createOrderSchema, request.body);
      return reply.status(201).send(await createPublicOrder(body));
    }
  );

  app.get('/orders', { preHandler: authenticate }, async (request, reply) => {
    const query = parseOrThrow(listQuerySchema, request.query);
    return reply.send(await listOrdersForUser(request.userId, query.status, query.page, query.limit));
  });

  app.patch('/orders/:id/status', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(statusUpdateSchema, request.body);
    return reply.send(await updateOrderStatus(request.userId, id, body.status));
  });
}
