import { OrderStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../errors/AppError';
import { logger } from '../../lib/logger';
import { whatsapp } from '../../integrations/whatsapp';
import { getTableByPublicCode } from '../tables/tables.service';
import { listPublicCatalogForUser } from '../catalog/catalog.service';
import { buildOrderNotification } from './order-message';

export interface CreateOrderItemInput {
  productId: string;
  quantity: number;
  notes?: string;
}

export interface CreateOrderInput {
  tableCode: string;
  items: CreateOrderItemInput[];
  notes?: string;
}

export async function getPublicMenu(tableCode: string) {
  const table = await getTableByPublicCode(tableCode);
  const categories = await listPublicCatalogForUser(table.userId);
  return { table: { id: table.id, name: table.name }, categories };
}

export async function createPublicOrder(input: CreateOrderInput) {
  const table = await getTableByPublicCode(input.tableCode);

  const productIds = input.items.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, category: { userId: table.userId } },
  });

  if (products.length !== new Set(productIds).size) {
    throw AppError.notFound('Um ou mais produtos do pedido não foram encontrados');
  }

  const unavailable = products.find((product) => !product.available);
  if (unavailable) {
    throw AppError.conflict(`"${unavailable.name}" não está mais disponível`);
  }

  const productById = new Map(products.map((product) => [product.id, product]));

  let totalCents = 0;
  const itemsData = input.items.map((item) => {
    const product = productById.get(item.productId)!;
    totalCents += product.priceCents * item.quantity;
    return {
      productId: product.id,
      productName: product.name,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
      notes: item.notes,
    };
  });

  const order = await prisma.order.create({
    data: { tableId: table.id, notes: input.notes, totalCents, items: { create: itemsData } },
    include: { items: true },
  });

  const user = await prisma.user.findUnique({ where: { id: table.userId } });
  if (user?.kitchenPhoneE164) {
    const message = buildOrderNotification({
      tableName: table.name,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        notes: item.notes ?? undefined,
      })),
      notes: order.notes ?? undefined,
      totalCents: order.totalCents,
    });

    // Falha no envio não deve derrubar o pedido — ele já está salvo no banco;
    // a notificação é um canal de conveniência, não a fonte da verdade.
    whatsapp
      .sendMessage(user.kitchenPhoneE164, message)
      .catch((error) => logger.error({ err: error, orderId: order.id }, 'Falha ao notificar a cozinha'));
  }

  return order;
}

export async function listOrdersForUser(userId: string, status?: OrderStatus, page = 1, limit = 200) {
  return prisma.order.findMany({
    where: { status, table: { userId } },
    include: { items: true, table: true },
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip: (page - 1) * limit,
  });
}

export async function updateOrderStatus(userId: string, orderId: string, status: OrderStatus) {
  const order = await prisma.order.findFirst({ where: { id: orderId, table: { userId } } });
  if (!order) throw AppError.notFound('Pedido não encontrado');
  return prisma.order.update({ where: { id: orderId }, data: { status } });
}
