# 🍽️ MesaZap

**Cardápio via QR Code na mesa — o pedido cai direto no WhatsApp da cozinha, sem
comissão de app de delivery e sem o cliente instalar nada.**

Diferente do [LojaPix](../LojaPix) (que é pra entrega/retirada com Pix): aqui o
cliente está sentado na mesa, o pagamento continua sendo com o garçom no final —
o produto só resolve "como o pedido chega até a cozinha rápido", não pagamento.

## Índice

- [O que é](#-o-que-é)
- [Como funciona](#-como-funciona)
- [Stack técnica](#-stack-técnica)
- [Estrutura do projeto](#-estrutura-do-projeto)
- [Como rodar localmente](#-como-rodar-localmente)
- [HTTP — endpoints](#-http--endpoints)
- [Segurança e privacidade](#-segurança-e-privacidade)
- [Testes e CI](#-testes-e-ci)
- [Decisões de arquitetura (trade-offs)](#-decisões-de-arquitetura-trade-offs)
- [Roadmap](#-roadmap)

## 🪑 O que é

1. Você cola um QR Code em cada mesa (gerado automaticamente pelo painel).
2. O cliente escaneia, vê o cardápio no navegador — sem baixar app nenhum — e
   monta o pedido.
3. Ao confirmar, o pedido cai na hora no WhatsApp da cozinha, com o nome da mesa,
   os itens e alguma observação ("sem cebola", "ponto da carne", etc).
4. A cozinha acompanha os pedidos chegando no painel (`cozinha.html`) e vai
   avançando o status: recebido → preparando → pronto → fechado.

## ⚙️ Como funciona

```mermaid
sequenceDiagram
    participant C as Cliente (celular)
    participant M as mesa.html
    participant A as API
    participant W as WhatsApp da cozinha
    participant K as cozinha.html (equipe)

    C->>M: escaneia o QR Code da mesa
    M->>A: GET /public/menu?code=...
    A-->>M: cardápio do restaurante
    C->>M: monta o pedido, confirma
    M->>A: POST /public/orders
    A->>A: calcula total, salva pedido
    A->>W: manda notificação (mesa + itens + total)
    K->>A: acompanha pedidos, avança status
```

## 📦 Stack técnica

| Camada | Tecnologias |
|---|---|
| API | Node.js 20+ · TypeScript · Fastify 5 · Zod · Prisma 6 · PostgreSQL 16 |
| Auth | JWT RS256 (`@fastify/jwt`) + refresh token rotativo — só a equipe usa login |
| WhatsApp | `@whiskeysockets/baileys` (adapter `stub`\|`baileys`) — só envia, pro número da cozinha |
| QR Code | `qrcode` — uma imagem por mesa, gerada sob demanda |
| Cliente/Cozinha | HTML + JS puro (`mesa.html`, `cozinha.html`) — sem framework |
| Testes | Vitest |
| CI | GitHub Actions (lint + typecheck + test + build, com Postgres) |

## 📁 Estrutura do projeto

```
MesaZap/
├── prisma/schema.prisma     # User, Category, Product, Table, Order, OrderItem
├── src/
│   ├── modules/
│   │   ├── auth/             # cadastro/login do restaurante + configurações
│   │   ├── catalog/          # categorias e produtos (por restaurante)
│   │   ├── tables/           # mesas — código público + QR Code
│   │   └── orders/
│   │       ├── order-message.ts    # texto da notificação — puro, testado
│   │       ├── orders.service.ts
│   │       └── orders.routes.ts
│   ├── integrations/whatsapp/ # adapter stub|baileys (só envio)
│   └── app.ts / server.ts
├── public/
│   ├── mesa.html      # cliente: cardápio + carrinho + envio do pedido
│   └── cozinha.html   # equipe: login, pedidos, mesas (QR), cardápio, config
└── tests/
```

## ⚡ Como rodar localmente

```bash
docker compose up -d
npm install
npm run keys:generate   # cole a saída no seu .env
npm run db:migrate
npm run db:seed
npm run dev
```

- Painel da cozinha: **http://localhost:4900/cozinha.html** —
  `dono@mesazap.demo` / `demo1234`
- No painel, a seção "Mesas" mostra o QR Code de cada mesa (a semente já cria
  "Mesa 1"). Escaneie ou copie o link pra abrir o cardápio como cliente.
- Configure o número de WhatsApp da cozinha em "Configurações" antes de testar
  o envio de pedido de verdade.

## 🔌 HTTP — endpoints

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | — | Conta do restaurante |
| PATCH | `/settings` | JWT | Define o WhatsApp da cozinha |
| GET/POST/PATCH/DELETE | `/categories`, `/products` | JWT | Cardápio |
| GET/POST/DELETE | `/tables` | JWT | Mesas (inclui QR Code em base64) |
| GET | `/public/menu?code=...` | — | Cardápio pra uma mesa específica |
| POST | `/public/orders` | — | Cria o pedido e notifica a cozinha |
| GET | `/orders` | JWT | Lista pedidos (filtro por status) |
| PATCH | `/orders/:id/status` | JWT | Avança o status do pedido |

## 🔐 Segurança e privacidade

- Código público da mesa é aleatório (8 caracteres hex, com retry em caso de
  colisão) — não dá pra adivinhar o código de outra mesa a partir do seu.
- Todo dado de cardápio/mesa/pedido é resolvido a partir do `userId` do JWT — a
  equipe de um restaurante nunca enxerga pedido ou mesa de outro.
- Notificação de WhatsApp é best-effort: se falhar (sessão caiu, número errado),
  o pedido continua salvo e visível no painel — o WhatsApp é conveniência, não a
  fonte da verdade do pedido.

## 🧪 Testes e CI

```bash
npm test
```

25 testes cobrindo: texto da notificação (mesa, itens, observação, total),
cardápio (filtra categoria sem produto disponível, bloqueia produto de categoria
alheia), mesas (geração de código único com retry em colisão, 404 pra código
inexistente, isolamento por restaurante), e pedidos (produto inexistente ou
indisponível rejeitado, cálculo de total, notificação condicionada a ter telefone
da cozinha configurado, isolamento de status por restaurante).

## 🧭 Decisões de arquitetura (trade-offs)

- **Sem conceito de "fechar a conta da mesa"**: o produto resolve "pedido chega
  rápido na cozinha", não substitui um sistema de PDV/caixa. Uma mesa pode gerar
  vários pedidos ao longo da refeição; somar e fechar a conta continua sendo
  trabalho de quem já cuida disso no restaurante.
- **Um único número de WhatsApp por restaurante, sem pareamento**: diferente dos
  outros projetos da série, aqui não existe fluxo de "vincular com código" — o
  dono só digita o número da cozinha nas configurações. Isso evita manter uma
  sessão Baileys por restaurante; o preço é que só um número recebe notificação
  por conta.
- **HTML puro pro cliente e pra cozinha, não um app separado**: o cardápio abre
  puro no navegador do celular via link/QR — exatamente o ponto de não depender
  de instalar nada. Um framework de frontend não agregaria aqui, já que não tem
  estado complexo o suficiente pra justificar.

## 🗺️ Roadmap

- Fechar conta consolidada de uma mesa (soma de todos os pedidos do período)
- Tempo estimado de preparo mostrado pro cliente
- Múltiplos números de WhatsApp por restaurante (cozinha vs. salão)
- Impressora térmica como canal alternativo ao WhatsApp

## 📄 Licença

Projeto pessoal — todos os direitos reservados.
