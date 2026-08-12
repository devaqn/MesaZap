export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface OrderNotificationItem {
  productName: string;
  quantity: number;
  notes?: string;
}

export interface OrderNotificationInput {
  tableName: string;
  items: OrderNotificationItem[];
  notes?: string;
  totalCents: number;
}

export function buildOrderNotification(input: OrderNotificationInput): string {
  const itemLines = input.items.map((item) => {
    const noteSuffix = item.notes ? ` (${item.notes})` : '';
    return `${item.quantity}x ${item.productName}${noteSuffix}`;
  });

  const lines = [`🔔 Novo pedido — ${input.tableName}`, '', ...itemLines];

  if (input.notes) {
    lines.push('', `Obs: "${input.notes}"`);
  }

  lines.push('', `Total: ${formatBRL(input.totalCents)}`);

  return lines.join('\n');
}
