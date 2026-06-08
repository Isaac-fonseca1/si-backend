# ── Build ────────────────────────────────────────────────────────
FROM node:22-slim AS builder
WORKDIR /app

# Prisma precisa de openssl
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY . .
RUN npm run build

# ── Runtime ──────────────────────────────────────────────────────
FROM node:22-slim AS runner
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Dependências completas (inclui prisma CLI e ts-node, usados em migrate/seed
# no startup do container). --include=dev garante que não sejam podadas.
COPY package*.json ./
RUN npm ci --include=dev
ENV NODE_ENV=production
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
COPY prisma ./prisma

EXPOSE 3001

# Aplica o schema no banco, popula o seed e sobe a API.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed; node dist/main"]
