#!/usr/bin/env node
// Bootstrap 1 lần: JS deps, Postgres + Prisma migrate/seed, Python venv + deps, .env.
import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const BACKEND = join(ROOT, 'backend');
const API = join(ROOT, 'apps', 'api');
const WEB = join(ROOT, 'apps', 'web');
const isWin = process.platform === 'win32';
const sysPython = isWin ? 'python' : 'python3';

function run(cmd, args, cwd) {
  console.log(`\n$ ${cmd} ${args.join(' ')}   (cwd: ${cwd})`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) {
    console.error(`❌ Lệnh lỗi: ${cmd} ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
}

function ensureEnv(dir) {
  const example = join(dir, '.env.example');
  const env = join(dir, '.env');
  if (existsSync(example) && !existsSync(env)) {
    copyFileSync(example, env);
    console.log(`📝 Tạo ${env} từ .env.example — nhớ điền API key.`);
  }
}

function copyRootEnvIfMissing(targetDir) {
  const rootEnv = join(ROOT, '.env');
  const targetEnv = join(targetDir, '.env');
  if (existsSync(rootEnv) && !existsSync(targetEnv)) {
    copyFileSync(rootEnv, targetEnv);
    console.log(`📝 Copy root .env -> ${targetEnv} để Prisma / Vite load được.`);
  }
}

console.log('=== 1/5 · Cài JS dependencies ===');
run('pnpm', ['install'], ROOT);
run('pnpm', ['--filter', '@fakebook/shared', 'build'], ROOT);

console.log('\n=== 2/5 · Chuẩn bị .env ===');
[ROOT, API, WEB, BACKEND].forEach(ensureEnv);
[API, WEB].forEach(copyRootEnvIfMissing);

console.log('\n=== 3/5 · Postgres (docker) + Prisma migrate + seed ===');
run('docker', ['compose', 'up', '-d', 'db'], ROOT);
run('pnpm', ['--filter', 'api', 'exec', 'prisma', 'generate'], ROOT);
run('pnpm', ['--filter', 'api', 'exec', 'prisma', 'migrate', 'deploy'], ROOT);
run('pnpm', ['--filter', 'api', 'run', 'db:seed'], ROOT);

console.log('\n=== 4/5 · Python venv + dependencies ===');
if (!existsSync(join(BACKEND, '.venv'))) run(sysPython, ['-m', 'venv', '.venv'], BACKEND);
const venvPy = isWin
  ? join(BACKEND, '.venv', 'Scripts', 'python.exe')
  : join(BACKEND, '.venv', 'bin', 'python');
run(venvPy, ['-m', 'pip', 'install', '--upgrade', 'pip'], BACKEND);
run(venvPy, ['-m', 'pip', 'install', '-r', 'requirements.txt'], BACKEND);

console.log('\n=== 5/5 · Xong! ===');
console.log('✅ Setup hoàn tất. Tiếp theo:');
console.log('   1) Kiểm tra key trong backend/.env (OPENAI_API_KEY, GEMINI_API_KEY).');
console.log('   2) pnpm dev:all   → chạy cả 4 dịch vụ.');
console.log('   3) Mở http://127.0.0.1:5173/products → Upload Excel → "Đồng bộ sang AI KB".');
console.log('   4) pnpm ai:reindex   → build embeddings ảnh cho toàn bộ sản phẩm.');
