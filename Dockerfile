# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
# Practice mode, where anyone can sign in as anyone, has to be asked for.
ENV NODE_ENV=production PORT=3000 API_MODE=real
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/server ./server
USER node
EXPOSE 3000
# The service waits this long for a database that is still starting.
HEALTHCHECK --interval=30s --timeout=3s --start-period=90s --start-interval=2s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "server/index.ts"]
