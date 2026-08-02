import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import prisma from '../../lib/prisma';

interface QuickReplyDefinition {
  name: string;
  when: string;
  reply: string;
}

const catalogPath = path.resolve(__dirname, '../../../../../backend-new/quick_replies.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as Record<string, QuickReplyDefinition>;
export const quickReplyText = (command: string): string | null => catalog[command]?.reply || null;
export const QUICK_REPLY_PRESETS = Object.entries(catalog).map(([command, preset]) => ({
  command,
  name: preset.name,
  description: preset.when,
}));

const allowedCommands = new Set<string>(QUICK_REPLY_PRESETS.map((preset) => preset.command));
export const quickReplyUploadsDir = path.join(__dirname, '../../../storage/quick-replies');

interface UploadedImage {
  mimetype: string;
  buffer: Buffer;
}

export async function ensureQuickReplyMediaTable(): Promise<void> {
  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "pancake_quick_reply_media" (
      "command" TEXT PRIMARY KEY,
      "image_urls" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;
}

export async function getQuickReplyImageUrls(command: string): Promise<string[]> {
  if (!allowedCommands.has(command)) return [];
  const rows = await prisma.$queryRaw<Array<{ imageUrls: unknown }>>`
    SELECT "image_urls" AS "imageUrls"
    FROM "pancake_quick_reply_media"
    WHERE "command" = ${command}
    LIMIT 1
  `;
  return Array.isArray(rows[0]?.imageUrls)
    ? rows[0].imageUrls.filter((url): url is string => typeof url === 'string')
    : [];
}

export async function listQuickReplyMedia() {
  const rows = await prisma.$queryRaw<Array<{ command: string; imageUrls: unknown }>>`
    SELECT "command", "image_urls" AS "imageUrls" FROM "pancake_quick_reply_media"
  `;
  const images = new Map(rows.map((row) => [
    row.command,
    Array.isArray(row.imageUrls) ? row.imageUrls.filter((url): url is string => typeof url === 'string') : [],
  ]));
  return QUICK_REPLY_PRESETS.map((preset) => ({ ...preset, imageUrls: images.get(preset.command) || [] }));
}

export async function replaceQuickReplyImages(command: string, files: UploadedImage[]): Promise<string[]> {
  if (!allowedCommands.has(command)) throw new Error('Quick reply không hợp lệ');
  fs.mkdirSync(quickReplyUploadsDir, { recursive: true });
  const previous = await getQuickReplyImageUrls(command);
  const imageUrls = files.map((file) => {
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' } as Record<string, string>)[file.mimetype];
    if (!ext) throw new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF');
    const filename = `${randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(quickReplyUploadsDir, filename), file.buffer);
    return `/static/quick-replies/${filename}`;
  });
  try {
    await prisma.$executeRaw`
      INSERT INTO "pancake_quick_reply_media" ("command", "image_urls", "updated_at")
      VALUES (${command}, CAST(${JSON.stringify(imageUrls)} AS jsonb), CURRENT_TIMESTAMP)
      ON CONFLICT ("command") DO UPDATE
      SET "image_urls" = EXCLUDED."image_urls", "updated_at" = CURRENT_TIMESTAMP
    `;
  } catch (error) {
    imageUrls.forEach(removeStoredImage);
    throw error;
  }
  previous.forEach(removeStoredImage);
  return imageUrls;
}

function removeStoredImage(imageUrl: string): void {
  if (!imageUrl.startsWith('/static/quick-replies/')) return;
  try {
    fs.unlinkSync(path.join(quickReplyUploadsDir, path.basename(imageUrl)));
  } catch (error: any) {
    if (error?.code !== 'ENOENT') console.error('[Pancake] Failed to remove quick reply image:', error.message);
  }
}
