FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN --mount=type=secret,id=registry_ca,target=/tmp/registry-ca.crt \
    if [ -f /tmp/registry-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/registry-ca.crt; fi; \
    npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json prisma.config.ts ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY scripts scripts
COPY apps/api/prisma apps/api/prisma
RUN --mount=type=secret,id=registry_ca,target=/tmp/registry-ca.crt \
    if [ -f /tmp/registry-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/registry-ca.crt; fi; \
    pnpm install --frozen-lockfile --filter @applyflow/api... --filter applyflow
COPY apps/api apps/api
RUN --mount=type=secret,id=registry_ca,target=/tmp/registry-ca.crt \
    if [ -f /tmp/registry-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/registry-ca.crt; fi; \
    pnpm db:generate && pnpm --filter @applyflow/api build && pnpm --filter @applyflow/api deploy --legacy --prod /out

FROM build AS migrate
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && pnpm exec prisma version
USER node
CMD ["pnpm","db:migrate"]

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
USER node
EXPOSE 3001
CMD ["node","dist/main.js"]
