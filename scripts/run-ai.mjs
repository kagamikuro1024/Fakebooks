#!/usr/bin/env node
// Chạy lõi AI Python (uvicorn) hoặc reindex ảnh, dùng venv backend/.venv.
// Tự dò đường dẫn python theo OS (Windows: Scripts\python.exe, Unix: bin/python).
import { spawn } from 'node:child_process';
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

if (!existsSync(venvPython)) {
  console.warn(`⚠️  Chưa thấy ${BACKEND_DIR}/.venv — nên chạy \`pnpm setup\` trước. Tạm dùng python hệ thống.`);
}

const reindex = process.argv.includes('--reindex');
const args = reindex
  ? ['reindex_images.py', ...process.argv.slice(2).filter((a) => a !== '--reindex')]
  : ['-m', 'uvicorn', BACKEND_DIR === 'backend-new' ? 'app.main:app' : 'ai_server:app', '--host', '0.0.0.0', '--port', process.env.AI_PORT || '8000'];

const child = spawn(python, args, { cwd: BACKEND, stdio: 'inherit', env: process.env });
child.on('exit', (code) => process.exit(code ?? 0));
child.on('error', (err) => {
  console.error('❌ Không chạy được Python:', err.message);
  process.exit(1);
});
