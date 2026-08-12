import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseOrThrow } from '../../middlewares/validate';
import { authenticate } from '../../middlewares/authenticate';
import { createTable, listTablesForUser, deleteTable } from './tables.service';

const createTableSchema = z.object({ name: z.string().min(1).max(40) });
const idParamSchema = z.object({ id: z.string().uuid() });

export async function tablesRoutes(app: FastifyInstance) {
  app.get('/tables', { preHandler: authenticate }, async (request, reply) => {
    return reply.send(await listTablesForUser(request.userId));
  });

  app.post('/tables', { preHandler: authenticate }, async (request, reply) => {
    const body = parseOrThrow(createTableSchema, request.body);
    return reply.status(201).send(await createTable(request.userId, body.name));
  });

  app.delete('/tables/:id', { preHandler: authenticate }, async (request, reply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    await deleteTable(request.userId, id);
    return reply.status(204).send();
  });
}
