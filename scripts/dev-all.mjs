#!/usr/bin/env node
// 1 lệnh chạy TOÀN BỘ hệ thống: Postgres (docker) + Express api + Vite web + lõi AI Python.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const BACKEND_DIR = process.env.AI_BACKEND_DIR || 'backend-new';
const BACKEND = join(ROOT, BACKEND_DIR);
const isWin = process.platform === 'win32';

const venvPython = isWin
  ? join(BACKEND, '.venv', 'Scripts', 'python.exe')
  : join(BACKEND, '.venv', 'bin', 'python');
const python = existsSync(venvPython) ? venvPython : (isWin ? 'python' : 'python3');
const AI_PORT = process.env.AI_PORT || '8000';
const aiApp = BACKEND_DIR === 'backend-new' ? 'app.main:app' : 'ai_server:app';

if (!existsSync(BACKEND)) {
  console.error(`❌ Không tìm thấy thư mục AI backend: ${BACKEND_DIR}`);
  process.exit(1);
}

if (!existsSync(venvPython)) {
  console.warn(`⚠️  Chưa thấy ${BACKEND_DIR}/.venv — nên chạy \`pnpm setup\` trước. Tạm dùng python hệ thống.`);
}

// 1) Postgres qua docker (chỉ 1 DB duy nhất, cả Express & AI cùng trỏ vào)
console.log('🐘 docker compose up -d db ...');
const db = spawnSync('docker', ['compose', 'up', '-d', 'db'], { cwd: ROOT, stdio: 'inherit', shell: isWin });
if (db.status !== 0) {
  console.error('❌ Không khởi động được Postgres. Hãy bật Docker Desktop rồi chạy lại.');
  process.exit(1);
}

// 2) Đồng bộ Prisma schema trước khi API bắt đầu polling Pancake.
console.log('🗃️  pnpm prisma db push ...');
const prisma = spawnSync('pnpm', ['prisma', 'db', 'push'], {
  cwd: join(ROOT, 'apps', 'api'),
  stdio: 'inherit',
  shell: isWin,
});
if (prisma.status !== 0) {
  console.error('❌ Không đồng bộ được Prisma schema. Kiểm tra apps/api/.env rồi chạy lại.');
  process.exit(1);
}

const procs = [];
function start(name, color, cmd, args, cwd) {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, PYTHONUNBUFFERED: '1' }, shell: isWin });
  const tag = `\x1b[${color}m[${name}]\x1b[0m`;
  const pipe = (stream, out) =>
    stream.on('data', (d) =>
      d.toString().split(/\r?\n/).filter(Boolean).forEach((line) => out(`${tag} ${line}`)));
  pipe(child.stdout, console.log);
  pipe(child.stderr, console.error);
  child.on('exit', (code) => console.log(`${tag} đã thoát (code ${code})`));
  procs.push(child);
}

start('API', '36', isWin ? 'pnpm' : 'pnpm', ['--filter', 'api', 'dev'], ROOT);
start('WEB', '35', isWin ? 'pnpm' : 'pnpm', ['--filter', 'web', 'dev'], ROOT);
start('AI ', '33', python, ['-m', 'uvicorn', aiApp, '--host', '0.0.0.0', '--port', AI_PORT], BACKEND);

setTimeout(() => {
  console.log('\n──────────────────────────────────────────────');
  console.log('  WEB  http://localhost:5173    Fakebook UI');
  console.log('  API  http://localhost:4000    Express + Postgres');
  console.log(`  AI   http://localhost:${AI_PORT}    FastAPI core (${BACKEND_DIR})`);
  console.log('  Ctrl-C để dừng tất cả.');
  console.log('──────────────────────────────────────────────\n');
}, 2500);

function shutdown() {
  console.log('\n🛑 Đang dừng tất cả tiến trình...');
  for (const p of procs) {
    try { p.kill(); } catch { /* ignore */ }
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
