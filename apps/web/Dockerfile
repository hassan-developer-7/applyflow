FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=secret,id=registry_ca,target=/tmp/registry-ca.crt \
    if [ -f /tmp/registry-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/registry-ca.crt; fi; \
    npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN --mount=type=secret,id=registry_ca,target=/tmp/registry-ca.crt \
    if [ -f /tmp/registry-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/registry-ca.crt; fi; \
    pnpm --filter applyflow --filter @applyflow/web install --frozen-lockfile --ignore-scripts
COPY apps/web apps/web
RUN pnpm --filter @applyflow/web build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node","apps/web/server.js"]
