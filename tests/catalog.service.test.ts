import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';

const {
  categoryFindManyMock,
  categoryFindFirstMock,
  categoryCreateMock,
  categoryDeleteMock,
  productFindFirstMock,
  productCreateMock,
  productDeleteMock,
} = vi.hoisted(() => ({
  categoryFindManyMock: vi.fn(),
  categoryFindFirstMock: vi.fn(),
  categoryCreateMock: vi.fn(),
  categoryDeleteMock: vi.fn(),
  productFindFirstMock: vi.fn(),
  productCreateMock: vi.fn(),
  productDeleteMock: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    category: {
      findMany: categoryFindManyMock,
      findFirst: categoryFindFirstMock,
      create: categoryCreateMock,
      delete: categoryDeleteMock,
    },
    product: {
      findFirst: productFindFirstMock,
      create: productCreateMock,
      delete: productDeleteMock,
    },
  },
}));

import { listPublicCatalogForUser, createProduct, deleteCategory, deleteProduct } from '../src/modules/catalog/catalog.service';

describe('listPublicCatalogForUser', () => {
  it('filters out categories with no available products', async () => {
    categoryFindManyMock.mockResolvedValue([
      { id: 'c1', name: 'Petiscos', products: [{ id: 'p1', available: true }] },
      { id: 'c2', name: 'Vazia', products: [] },
    ]);

    const result = await listPublicCatalogForUser('user-1');

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('c1');
  });
});

describe('createProduct', () => {
  beforeEach(() => {
    categoryFindFirstMock.mockReset();
    productCreateMock.mockReset();
  });

  it('rejects when the category does not belong to the user', async () => {
    categoryFindFirstMock.mockResolvedValue(null);

    await expect(
      createProduct('user-1', { categoryId: 'missing', name: 'X', priceCents: 100 })
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(productCreateMock).not.toHaveBeenCalled();
  });

  it('creates the product when the category belongs to the user', async () => {
    categoryFindFirstMock.mockResolvedValue({ id: 'c1', userId: 'user-1' });
    productCreateMock.mockResolvedValue({ id: 'p1' });

    await createProduct('user-1', { categoryId: 'c1', name: 'X-Burger', priceCents: 2800 });

    expect(productCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'X-Burger', priceCents: 2800 }) })
    );
  });
});

describe('deleteCategory', () => {
  it('blocks deletion when the category still has products', async () => {
    categoryFindFirstMock.mockResolvedValue({ id: 'c1', userId: 'user-1', products: [{ id: 'p1' }] });

    await expect(deleteCategory('user-1', 'c1')).rejects.toMatchObject({ statusCode: 409 });
    expect(categoryDeleteMock).not.toHaveBeenCalled();
  });

  it('deletes when there are no products left', async () => {
    categoryFindFirstMock.mockResolvedValue({ id: 'c1', userId: 'user-1', products: [] });

    await deleteCategory('user-1', 'c1');

    expect(categoryDeleteMock).toHaveBeenCalledWith({ where: { id: 'c1' } });
  });
});

describe('deleteProduct', () => {
  beforeEach(() => {
    productFindFirstMock.mockReset();
    productDeleteMock.mockReset();
  });

  it('rejects when the product does not belong to the user', async () => {
    productFindFirstMock.mockResolvedValue(null);

    await expect(deleteProduct('user-1', 'missing')).rejects.toMatchObject({ statusCode: 404 });
    expect(productDeleteMock).not.toHaveBeenCalled();
  });

  it('deletes the product when there is no order history', async () => {
    productFindFirstMock.mockResolvedValue({ id: 'p1' });
    productDeleteMock.mockResolvedValue({ id: 'p1' });

    await deleteProduct('user-1', 'p1');

    expect(productDeleteMock).toHaveBeenCalledWith({ where: { id: 'p1' } });
  });

  // Regressão: excluir um produto que já apareceu em algum pedido violava a FK
  // (OrderItem -> Product) e vazava um erro 500 cru pro admin, em vez de uma
  // mensagem explicando que existe histórico de pedido no caminho.
  it('converts a foreign-key violation (product has order history) into a friendly conflict', async () => {
    productFindFirstMock.mockResolvedValue({ id: 'p1' });
    productDeleteMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
        code: 'P2003',
        clientVersion: '6.19.3',
      })
    );

    await expect(deleteProduct('user-1', 'p1')).rejects.toMatchObject({ statusCode: 409 });
  });

  it('rethrows any other unexpected error as-is', async () => {
    productFindFirstMock.mockResolvedValue({ id: 'p1' });
    productDeleteMock.mockRejectedValue(new Error('conexão caiu'));

    await expect(deleteProduct('user-1', 'p1')).rejects.toThrow('conexão caiu');
  });
});
