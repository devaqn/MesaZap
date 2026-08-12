import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  productFindManyMock,
  orderCreateMock,
  orderFindFirstMock,
  orderUpdateMock,
  userFindUniqueMock,
  sendMessageMock,
  getTableByPublicCodeMock,
  listPublicCatalogForUserMock,
} = vi.hoisted(() => ({
  productFindManyMock: vi.fn(),
  orderCreateMock: vi.fn(),
  orderFindFirstMock: vi.fn(),
  orderUpdateMock: vi.fn(),
  userFindUniqueMock: vi.fn(),
  sendMessageMock: vi.fn(),
  getTableByPublicCodeMock: vi.fn(),
  listPublicCatalogForUserMock: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    product: { findMany: productFindManyMock },
    order: { create: orderCreateMock, findFirst: orderFindFirstMock, update: orderUpdateMock },
    user: { findUnique: userFindUniqueMock },
  },
}));

vi.mock('../src/integrations/whatsapp', () => ({
  whatsapp: { sendMessage: sendMessageMock, start: vi.fn(), onMessage: vi.fn() },
}));

vi.mock('../src/modules/tables/tables.service', () => ({
  getTableByPublicCode: getTableByPublicCodeMock,
}));

vi.mock('../src/modules/catalog/catalog.service', () => ({
  listPublicCatalogForUser: listPublicCatalogForUserMock,
}));

import { getPublicMenu, createPublicOrder, updateOrderStatus } from '../src/modules/orders/orders.service';

const table = { id: 'table-1', userId: 'user-1', name: 'Mesa 7', publicCode: 'abc123' };

describe('getPublicMenu', () => {
  it('combines the table and the catalog', async () => {
    getTableByPublicCodeMock.mockResolvedValue(table);
    listPublicCatalogForUserMock.mockResolvedValue([{ id: 'c1', products: [] }]);

    const result = await getPublicMenu('abc123');

    expect(result.table).toEqual({ id: 'table-1', name: 'Mesa 7' });
    expect(result.categories).toHaveLength(1);
  });
});

const products = [
  { id: 'p1', name: 'X-Burger', priceCents: 2800, available: true },
  { id: 'p2', name: 'Refrigerante', priceCents: 700, available: true },
];

describe('createPublicOrder', () => {
  beforeEach(() => {
    productFindManyMock.mockReset();
    orderCreateMock.mockReset();
    userFindUniqueMock.mockReset();
    sendMessageMock.mockReset();
    sendMessageMock.mockResolvedValue(undefined);
    getTableByPublicCodeMock.mockReset();
    getTableByPublicCodeMock.mockResolvedValue(table);
  });

  it('rejects an order referencing a product that does not exist', async () => {
    productFindManyMock.mockResolvedValue([products[0]]);

    await expect(
      createPublicOrder({
        tableCode: 'abc123',
        items: [
          { productId: 'p1', quantity: 1 },
          { productId: 'does-not-exist', quantity: 1 },
        ],
      })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects an order with an unavailable product', async () => {
    productFindManyMock.mockResolvedValue([{ ...products[0], available: false }]);

    await expect(
      createPublicOrder({ tableCode: 'abc123', items: [{ productId: 'p1', quantity: 1 }] })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('computes the total and notifies the kitchen over WhatsApp when a phone is configured', async () => {
    productFindManyMock.mockResolvedValue(products);
    orderCreateMock.mockResolvedValue({
      id: 'order-1',
      notes: null,
      totalCents: 3500,
      items: [
        { productName: 'X-Burger', quantity: 1, notes: null },
        { productName: 'Refrigerante', quantity: 1, notes: null },
      ],
    });
    userFindUniqueMock.mockResolvedValue({ id: 'user-1', kitchenPhoneE164: '+5511999998888' });

    await createPublicOrder({
      tableCode: 'abc123',
      items: [
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 1 },
      ],
    });

    expect(orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tableId: 'table-1', totalCents: 3500 }) })
    );
    expect(sendMessageMock).toHaveBeenCalledWith('+5511999998888', expect.stringContaining('Mesa 7'));
  });

  it('does not attempt to send WhatsApp when no kitchen phone is configured', async () => {
    productFindManyMock.mockResolvedValue([products[0]]);
    orderCreateMock.mockResolvedValue({ id: 'order-1', notes: null, totalCents: 2800, items: [] });
    userFindUniqueMock.mockResolvedValue({ id: 'user-1', kitchenPhoneE164: null });

    await createPublicOrder({ tableCode: 'abc123', items: [{ productId: 'p1', quantity: 1 }] });

    expect(sendMessageMock).not.toHaveBeenCalled();
  });
});

describe('updateOrderStatus', () => {
  beforeEach(() => {
    orderFindFirstMock.mockReset();
    orderUpdateMock.mockReset();
  });

  it('rejects updating an order that does not belong to the user (via its table)', async () => {
    orderFindFirstMock.mockResolvedValue(null);
    await expect(updateOrderStatus('user-1', 'order-1', 'PREPARING')).rejects.toMatchObject({ statusCode: 404 });
    expect(orderUpdateMock).not.toHaveBeenCalled();
  });

  it('updates the status when the order belongs to the user', async () => {
    orderFindFirstMock.mockResolvedValue({ id: 'order-1' });
    await updateOrderStatus('user-1', 'order-1', 'PREPARING');
    expect(orderUpdateMock).toHaveBeenCalledWith({ where: { id: 'order-1' }, data: { status: 'PREPARING' } });
  });
});
