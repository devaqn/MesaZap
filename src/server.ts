import { buildApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { whatsapp } from './integrations/whatsapp';

async function main() {
  const app = await buildApp();
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  logger.info(`MesaZap rodando em ${env.APP_BASE_URL}`);

  whatsapp.start().catch((error) => logger.error({ err: error }, 'Falha ao iniciar o WhatsApp'));
}

main().catch((error) => {
  logger.error({ err: error }, 'Falha ao iniciar o servidor');
  process.exit(1);
});
