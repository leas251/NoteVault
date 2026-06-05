# ──────────────────────────────────────────────
# NoteVault — Dockerfile
# ──────────────────────────────────────────────

# ── Development ───────────────────────────────
# Run AFTER Claude Code has scaffolded the project.
# Installs deps and starts both server + client.
FROM node:20-alpine AS development

RUN apk add --no-cache dumb-init
RUN npm install -g concurrently

WORKDIR /app

EXPOSE 5173 3001

CMD ["dumb-init", "sh", "-c", "\
  echo '>> Installing dependencies...' && \
  npm install && \
  npm install --prefix server && \
  npm install --prefix client && \
  echo '>> Starting dev servers...' && \
  npm run dev \
"]

# ── Build ─────────────────────────────────────
FROM node:20-alpine AS build

RUN apk add --no-cache dumb-init
WORKDIR /app

COPY package.json package-lock.json* ./
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm ci
COPY . .

RUN npm run build --workspace=server && npm run build --workspace=client

# ── Production ────────────────────────────────
FROM node:20-alpine AS production

RUN apk add --no-cache dumb-init wget
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/node_modules ./node_modules

RUN addgroup -S notevault && adduser -S notevault -G notevault
RUN mkdir -p /app/storage/notebooks /app/storage/images /app/storage/users \
    && chown -R notevault:notevault /app/storage

USER notevault
EXPOSE 3000
CMD ["dumb-init", "node", "server/dist/index.js"]
