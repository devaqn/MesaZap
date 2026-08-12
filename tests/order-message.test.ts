import { describe, it, expect } from 'vitest';
import { buildOrderNotification, formatBRL } from '../src/modules/orders/order-message';

const NBSP = ' ';

describe('formatBRL', () => {
  it('formats cents as Brazilian currency', () => {
    expect(formatBRL(2800)).toBe(`R$${NBSP}28,00`);
  });
});

describe('buildOrderNotification', () => {
  it('lists each item with quantity and includes the table name and total', () => {
    const message = buildOrderNotification({
      tableName: 'Mesa 7',
      items: [
        { productName: 'X-Burger', quantity: 2 },
        { productName: 'Refrigerante lata', quantity: 1 },
      ],
      totalCents: 6300,
    });

    expect(message).toContain('Mesa 7');
    expect(message).toContain('2x X-Burger');
    expect(message).toContain('1x Refrigerante lata');
    expect(message).toContain(`R$${NBSP}63,00`);
  });

  it('includes per-item notes in parentheses', () => {
    const message = buildOrderNotification({
      tableName: 'Mesa 3',
      items: [{ productName: 'X-Burger', quantity: 1, notes: 'sem cebola' }],
      totalCents: 2800,
    });

    expect(message).toContain('1x X-Burger (sem cebola)');
  });

  it('includes the order-level note when present', () => {
    const message = buildOrderNotification({
      tableName: 'Mesa 3',
      items: [{ productName: 'X-Burger', quantity: 1 }],
      notes: 'cliente com pressa',
      totalCents: 2800,
    });

    expect(message).toContain('cliente com pressa');
  });
});
