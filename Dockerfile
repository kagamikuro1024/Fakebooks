# Stage 1: Build packages
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web

# Install all dependencies (dev + prod)
RUN pnpm install --frozen-lockfile

# Build all packages (shared, api, web)
RUN pnpm build

# Stage 2: Final runner container
FROM debian:bookworm-slim
WORKDIR /app

# Prevent interactive prompts
ENV DEBIAN_FRONTEND=noninteractive

# Install system dependencies: Node.js, Python, Postgresql, Nginx, sudo
RUN apt-get update && apt-get install -y \
    curl \
    gnupg \
    python3 \
    python3-pip \
    python3-venv \
    postgresql \
    postgresql-contrib \
    nginx \
    git \
    sudo \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js (v22)
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && npm install -g pnpm

# Copy built workspace from builder
COPY --from=builder /app /app

# Copy python backend code
COPY backend /app/backend

# Copy storage directory with all 90 jpeg images
COPY apps/api/storage /app/apps/api/storage

# Install python dependencies inside venv
RUN python3 -m venv /app/backend/.venv \
    && /app/backend/.venv/bin/pip install --no-cache-dir -r /app/backend/requirements.txt

# Copy config files
COPY docker/nginx.conf /etc/nginx/sites-available/default
COPY docker/start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Expose port for Hugging Face Spaces (default 7860)
EXPOSE 7860

# Set environment variables
ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fakebook_ai?schema=public
ENV PUBLIC_BASE_URL=https://some1oe-tamdaphucloctho.hf.space
ENV WEB_ORIGIN=https://some1oe-tamdaphucloctho.hf.space
ENV AI_MODE=live
ENV AI_BASE_URL=http://127.0.0.1:8000

CMD ["/app/start.sh"]
