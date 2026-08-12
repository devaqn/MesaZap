import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../errors/AppError';

export async function listPublicCatalogForUser(userId: string) {
  const categories = await prisma.category.findMany({
    where: { userId },
    orderBy: { position: 'asc' },
    include: {
      products: {
        where: { available: true },
        orderBy: { position: 'asc' },
      },
    },
  });
  return categories.filter((category) => category.products.length > 0);
}

export interface CategoryInput {
  name: string;
  position?: number;
}

export async function listCategories(userId: string) {
  return prisma.category.findMany({ where: { userId }, orderBy: { position: 'asc' } });
}

export async function createCategory(userId: string, input: CategoryInput) {
  return prisma.category.create({ data: { userId, name: input.name, position: input.position ?? 0 } });
}

async function getCategoryOrThrow(userId: string, categoryId: string) {
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!category) throw AppError.notFound('Categoria não encontrada');
  return category;
}

export async function updateCategory(userId: string, categoryId: string, input: Partial<CategoryInput>) {
  await getCategoryOrThrow(userId, categoryId);
  return prisma.category.update({ where: { id: categoryId }, data: input });
}

export async function deleteCategory(userId: string, categoryId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    include: { products: true },
  });
  if (!category) throw AppError.notFound('Categoria não encontrada');
  if (category.products.length > 0) {
    throw AppError.conflict('Remova ou mova os produtos desta categoria antes de excluí-la');
  }
  await prisma.category.delete({ where: { id: categoryId } });
}

export interface ProductInput {
  categoryId: string;
  name: string;
  description?: string;
  priceCents: number;
  available?: boolean;
  position?: number;
}

export async function listProducts(userId: string) {
  return prisma.product.findMany({
    where: { category: { userId } },
    orderBy: [{ categoryId: 'asc' }, { position: 'asc' }],
  });
}

export async function createProduct(userId: string, input: ProductInput) {
  await getCategoryOrThrow(userId, input.categoryId);

  return prisma.product.create({
    data: {
      categoryId: input.categoryId,
      name: input.name,
      description: input.description,
      priceCents: input.priceCents,
      available: input.available ?? true,
      position: input.position ?? 0,
    },
  });
}

async function getProductOrThrow(userId: string, productId: string) {
  const product = await prisma.product.findFirst({ where: { id: productId, category: { userId } } });
  if (!product) throw AppError.notFound('Produto não encontrado');
  return product;
}

export async function updateProduct(userId: string, productId: string, input: Partial<ProductInput>) {
  await getProductOrThrow(userId, productId);

  if (input.categoryId) {
    await getCategoryOrThrow(userId, input.categoryId);
  }

  return prisma.product.update({ where: { id: productId }, data: input });
}

export async function deleteProduct(userId: string, productId: string) {
  await getProductOrThrow(userId, productId);

  try {
    await prisma.product.delete({ where: { id: productId } });
  } catch (error) {
    // P2003 = violação de chave estrangeira — o produto já tem pedidos (OrderItem)
    // referenciando ele. Sem isso, tentar excluir um produto com histórico vira
    // um 500 cru pro admin, sem explicar o que de fato aconteceu.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw AppError.conflict(
        'Não é possível excluir um produto que já tem pedidos — pause a disponibilidade em vez de excluir'
      );
    }
    throw error;
  }
}
