import { describe, it, expect, vi, beforeEach } from 'vitest';

const { tableFindUniqueMock, tableCreateMock, tableFindManyMock, tableFindFirstMock, tableDeleteMock } = vi.hoisted(() => ({
  tableFindUniqueMock: vi.fn(),
  tableCreateMock: vi.fn(),
  tableFindManyMock: vi.fn(),
  tableFindFirstMock: vi.fn(),
  tableDeleteMock: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    table: {
      findUnique: tableFindUniqueMock,
      create: tableCreateMock,
      findMany: tableFindManyMock,
      findFirst: tableFindFirstMock,
      delete: tableDeleteMock,
    },
  },
}));

import { createTable, getTableByPublicCode, deleteTable } from '../src/modules/tables/tables.service';

describe('createTable', () => {
  beforeEach(() => {
    tableFindUniqueMock.mockReset();
    tableCreateMock.mockReset();
  });

  it('generates a unique public code and creates the table', async () => {
    tableFindUniqueMock.mockResolvedValue(null); // nenhuma colisão
    tableCreateMock.mockResolvedValue({ id: 'table-1', publicCode: 'abc123' });

    await createTable('user-1', 'Mesa 7');

    expect(tableCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: 'user-1', name: 'Mesa 7' }) })
    );
  });

  it('retries when the generated code already exists', async () => {
    tableFindUniqueMock.mockResolvedValueOnce({ id: 'existing' }).mockResolvedValueOnce(null);
    tableCreateMock.mockResolvedValue({ id: 'table-1' });

    await createTable('user-1', 'Mesa 8');

    expect(tableFindUniqueMock).toHaveBeenCalledTimes(2);
    expect(tableCreateMock).toHaveBeenCalledTimes(1);
  });
});

describe('getTableByPublicCode', () => {
  it('throws a 404 when no table matches the code', async () => {
    tableFindUniqueMock.mockResolvedValue(null);
    await expect(getTableByPublicCode('does-not-exist')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns the table when found', async () => {
    tableFindUniqueMock.mockResolvedValue({ id: 'table-1', publicCode: 'abc123' });
    const table = await getTableByPublicCode('abc123');
    expect(table.id).toBe('table-1');
  });
});

describe('deleteTable', () => {
  beforeEach(() => {
    tableFindFirstMock.mockReset();
    tableDeleteMock.mockReset();
  });

  it('rejects when the table does not belong to the user', async () => {
    tableFindFirstMock.mockResolvedValue(null);
    await expect(deleteTable('user-1', 'table-1')).rejects.toMatchObject({ statusCode: 404 });
    expect(tableDeleteMock).not.toHaveBeenCalled();
  });

  it('deletes when the table belongs to the user', async () => {
    tableFindFirstMock.mockResolvedValue({ id: 'table-1', userId: 'user-1' });
    await deleteTable('user-1', 'table-1');
    expect(tableDeleteMock).toHaveBeenCalledWith({ where: { id: 'table-1' } });
  });
});
