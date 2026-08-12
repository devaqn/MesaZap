import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'dono@mesazap.demo';
const DEMO_PASSWORD = 'demo1234';

const CATALOG: Array<{ name: string; products: Array<{ name: string; description: string; priceCents: number }> }> = [
  {
    name: 'Petiscos',
    products: [
      { name: 'Batata frita', description: 'Porção com maionese da casa', priceCents: 2500 },
      { name: 'Coxinha (5un)', description: 'Massa fina, recheio de frango', priceCents: 2200 },
    ],
  },
  {
    name: 'Pratos',
    products: [
      { name: 'X-Burger', description: 'Pão, carne, queijo, alface e tomate', priceCents: 2800 },
      { name: 'Parmegiana', description: 'Filé empanado com molho e queijo', priceCents: 4500 },
    ],
  },
  {
    name: 'Bebidas',
    products: [
      { name: 'Refrigerante lata', description: 'Gelado', priceCents: 700 },
      { name: 'Chopp 300ml', description: '', priceCents: 1200 },
    ],
  },
];

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      passwordHash,
      restaurantName: 'Boteco do Zé',
      kitchenPhoneE164: '+5511999998888',
    },
  });

  for (let categoryIndex = 0; categoryIndex < CATALOG.length; categoryIndex += 1) {
    const categoryData = CATALOG[categoryIndex];
    const existing = await prisma.category.findFirst({ where: { userId: user.id, name: categoryData.name } });
    const category =
      existing ?? (await prisma.category.create({ data: { userId: user.id, name: categoryData.name, position: categoryIndex } }));

    for (let productIndex = 0; productIndex < categoryData.products.length; productIndex += 1) {
      const productData = categoryData.products[productIndex];
      const existingProduct = await prisma.product.findFirst({
        where: { categoryId: category.id, name: productData.name },
      });
      if (!existingProduct) {
        await prisma.product.create({
          data: {
            categoryId: category.id,
            name: productData.name,
            description: productData.description || undefined,
            priceCents: productData.priceCents,
            position: productIndex,
          },
        });
      }
    }
  }

  const existingTable = await prisma.table.findFirst({ where: { userId: user.id, name: 'Mesa 1' } });
  if (!existingTable) {
    await prisma.table.create({
      data: { userId: user.id, name: 'Mesa 1', publicCode: randomBytes(4).toString('hex') },
    });
  }

  console.log('✅ Seed concluído.');
  console.log(`   Login: ${DEMO_EMAIL} / senha: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
