# CEWERS multi-stage production build
FROM node:20-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/api/package.json ./packages/api/
COPY packages/console/package.json ./packages/console/
COPY packages/ussd/package.json ./packages/ussd/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM dependencies AS builder
COPY . .
RUN pnpm --filter @cewers/api prisma:generate
RUN pnpm -r run build

FROM node:20-alpine AS api-runner
RUN apk add --no-cache openssl
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/api/node_modules ./packages/api/node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/api/dist ./packages/api/dist
COPY --from=builder /app/packages/api/package.json ./packages/api/package.json
COPY --from=builder /app/packages/api/prisma ./packages/api/prisma
COPY --from=builder /app/packages/api/scripts/docker-start.sh ./packages/api/scripts/docker-start.sh
RUN chmod +x packages/api/scripts/docker-start.sh && chown -R node:node /app
USER node
EXPOSE 4000
CMD ["sh", "packages/api/scripts/docker-start.sh"]

FROM node:20-alpine AS ussd-runner
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/ussd/node_modules ./packages/ussd/node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/ussd/dist ./packages/ussd/dist
COPY --from=builder /app/packages/ussd/package.json ./packages/ussd/package.json
RUN chown -R node:node /app
USER node
EXPOSE 4001
CMD ["node", "packages/ussd/dist/server.js"]

FROM nginx:alpine AS console-runner
COPY --from=builder /app/packages/console/dist /usr/share/nginx/html
COPY packages/console/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
