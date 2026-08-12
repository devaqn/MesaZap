import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../errors/AppError';
import { env } from '../../config/env';

const MAX_CODE_ATTEMPTS = 5;

function generateCandidateCode(): string {
  return randomBytes(4).toString('hex'); // 8 caracteres, ex: "a3f9c012"
}

/**
 * Gera um código público único pra mesa, com retry em caso de colisão — mesmo
 * padrão usado pro código de pareamento do WhatsApp nos outros projetos da série.
 */
async function generateUniquePublicCode(): Promise<string> {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const candidate = generateCandidateCode();
    const existing = await prisma.table.findUnique({ where: { publicCode: candidate } });
    if (!existing) return candidate;
  }
  throw new AppError('Não foi possível gerar um código único pra mesa — tente novamente', 500);
}

export async function createTable(userId: string, name: string) {
  const publicCode = await generateUniquePublicCode();
  return prisma.table.create({ data: { userId, name, publicCode } });
}

export async function listTablesForUser(userId: string) {
  const tables = await prisma.table.findMany({ where: { userId }, orderBy: { name: 'asc' } });

  return Promise.all(
    tables.map(async (table) => {
      const menuUrl = `${env.APP_BASE_URL}/mesa.html?code=${table.publicCode}`;
      const qrCodeBase64 = (await QRCode.toDataURL(menuUrl)).split(',')[1];
      return { ...table, menuUrl, qrCodeBase64 };
    })
  );
}

export async function deleteTable(userId: string, tableId: string) {
  const table = await prisma.table.findFirst({ where: { id: tableId, userId } });
  if (!table) throw AppError.notFound('Mesa não encontrada');
  await prisma.table.delete({ where: { id: tableId } });
}

export async function getTableByPublicCode(publicCode: string) {
  const table = await prisma.table.findUnique({ where: { publicCode } });
  if (!table) throw AppError.notFound('Mesa não encontrada — confira o QR Code');
  return table;
}
