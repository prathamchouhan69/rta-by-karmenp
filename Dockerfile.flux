FROM node:22-alpine
COPY --from=oven/bun:1-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
COPY apps/proxy/package.json apps/proxy/
COPY apps/gateway/package.json apps/gateway/
COPY apps/flux/package.json apps/flux/
COPY apps/mobile/package.json apps/mobile/
COPY tools/mock-zoho/package.json tools/mock-zoho/
RUN bun install --frozen-lockfile --production --ignore-scripts
COPY apps/flux/ ./apps/flux/
WORKDIR /app/apps/flux
RUN mkdir -p data
ENV PORT=8788
EXPOSE 8788
CMD ["node", "src/server.js"]