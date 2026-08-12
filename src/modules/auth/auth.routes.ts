import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseOrThrow } from '../../middlewares/validate';
import { authenticate } from '../../middlewares/authenticate';
import { AppError } from '../../errors/AppError';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import {
  registerUser,
  validateCredentials,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  updateKitchenPhone,
} from './auth.service';

const registerSchema = z.object({
  restaurantName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8, 'Senha deve ter ao menos 8 caracteres'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const settingsSchema = z.object({
  kitchenPhoneE164: z.string().min(8).max(20),
});

function toPublicUser(user: { id: string; email: string; restaurantName: string; kitchenPhoneE164: string | null }) {
  return {
    id: user.id,
    email: user.email,
    restaurantName: user.restaurantName,
    kitchenPhoneE164: user.kitchenPhoneE164,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', async (request, reply) => {
    const body = parseOrThrow(registerSchema, request.body);
    const user = await registerUser(body);
    const accessToken = app.jwt.sign({ sub: user.id }, { expiresIn: env.JWT_ACCESS_EXPIRES });
    const refreshToken = await issueRefreshToken(user.id);
    return reply.status(201).send({ accessToken, refreshToken, user: toPublicUser(user) });
  });

  app.post('/auth/login', async (request, reply) => {
    const body = parseOrThrow(loginSchema, request.body);
    const user = await validateCredentials(body.email, body.password);
    const accessToken = app.jwt.sign({ sub: user.id }, { expiresIn: env.JWT_ACCESS_EXPIRES });
    const refreshToken = await issueRefreshToken(user.id);
    return reply.send({ accessToken, refreshToken, user: toPublicUser(user) });
  });

  app.post('/auth/refresh', async (request, reply) => {
    const body = parseOrThrow(refreshSchema, request.body);
    const { userId, refreshToken } = await rotateRefreshToken(body.refreshToken);
    const accessToken = app.jwt.sign({ sub: userId }, { expiresIn: env.JWT_ACCESS_EXPIRES });
    return reply.send({ accessToken, refreshToken });
  });

  app.post('/auth/logout', async (request, reply) => {
    const body = parseOrThrow(refreshSchema, request.body);
    await revokeRefreshToken(body.refreshToken);
    return reply.status(204).send();
  });

  app.get('/auth/me', { preHandler: authenticate }, async (request, reply) => {
    const user = await prisma.user.findUnique({ where: { id: request.userId } });
    if (!user) throw AppError.notFound('Conta não encontrada');
    return reply.send(toPublicUser(user));
  });

  app.patch('/settings', { preHandler: authenticate }, async (request, reply) => {
    const body = parseOrThrow(settingsSchema, request.body);
    const user = await updateKitchenPhone(request.userId, body.kitchenPhoneE164);
    return reply.send(toPublicUser(user));
  });
}
