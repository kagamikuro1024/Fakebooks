FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.15.5 --activate
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web
COPY backend-new/quick_replies.json ./backend-new/quick_replies.json
ENV VITE_API_BASE_URL=/api
RUN pnpm install --frozen-lockfile && pnpm build

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends nginx ca-certificates openssl postgresql-client && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.15.5 --activate
COPY --from=build /app /app
COPY apps/api/storage /app/apps/api/storage
COPY fakebook-start.sh /usr/local/bin/fakebook-start.sh
COPY fakebook-nginx.conf /etc/nginx/sites-available/default
RUN chmod +x /usr/local/bin/fakebook-start.sh
EXPOSE 7860
CMD ["/usr/local/bin/fakebook-start.sh"]
