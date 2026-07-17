#!/bin/bash
set -e

echo "🚀 Starting all services inside Docker container..."

# 1. Start PostgreSQL
echo "🔑 Configuring and starting PostgreSQL..."
chown -R postgres:postgres /var/lib/postgresql
chown -R postgres:postgres /var/run/postgresql

# Under Debian, pg_ctl or pg_ctlcluster is used, or simply service postgresql start
service postgresql start

# Wait for Postgres to be ready
until pg_isready -h localhost -p 5432 -U postgres; do
  echo "⏳ Waiting for PostgreSQL database to start..."
  sleep 1
done

echo "✅ PostgreSQL is ready."

# Set password for default 'postgres' user and create 'fakebook_ai' database if not exists
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
sudo -u postgres psql -c "CREATE DATABASE fakebook_ai;" || true

# 2. Database Migration & Seed
echo "🔄 Running Prisma migrations and seeding database..."
cd /app/apps/api

# Ensure prisma client is generated
npx prisma generate

# Apply migrations
npx prisma migrate deploy

# Run seed-demo to load all 90 products
pnpm db:seed:demo

# 3. Start Python FastAPI Server
echo "🐍 Starting FastAPI AI Server on port 8000..."
export PORT=8000
export DATABASE_URL="${DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/fakebook_ai?schema=public}"
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-https://some1oe-tamdaphucloctho.hf.space}"
export WEB_ORIGIN="${WEB_ORIGIN:-$PUBLIC_BASE_URL}"
export AI_API_KEY="${AI_API_KEY:-mock_key}"
export AI_BASE_URL="${AI_BASE_URL:-http://127.0.0.1:8000}"
export AI_MODE="${AI_MODE:-live}"
export EXPRESS_PUBLIC_BASE_URL="${EXPRESS_PUBLIC_BASE_URL:-$PUBLIC_BASE_URL}"
export AI_PUBLIC_BASE_URL="${AI_PUBLIC_BASE_URL:-$PUBLIC_BASE_URL}"
cd /app/backend
source .venv/bin/activate
python3 -m uvicorn ai_server:app --host 127.0.0.1 --port 8000 &

# 4. Start Express API Server
echo "🚀 Starting Express API Server on port 4000..."
cd /app/apps/api
export PORT=4000
node dist/index.js &

# 5. Start Nginx
echo "🌐 Starting Nginx proxy on port 7860..."
nginx -g "daemon off;"
