import { Router } from 'express';
import { randomUUID } from 'crypto';
import multer from 'multer';
import prisma from '../../lib/prisma';
import { ok, fail } from '../../lib/response';
import { env } from '../../config/env';
import { invalidatePancakeRuntimeCache } from './pancake.service';
import { listQuickReplyMedia, replaceQuickReplyImages } from './quick-reply-media';

export const pancakeRouter = Router();

const quickReplyImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 30 },
  fileFilter: (_req, file, cb) => /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF')),
});

interface PancakePageConfigRow {
  id: string;
  pageId: string;
  pageName: string | null;
  enabled: boolean;
  accessToken: string | null;
  pageAccessToken: string | null;
  channelName: string;
  productCode: string | null;
  product: Record<string, any> | null;
  warehouseId: string | null;
  needAssistanceTagId: string | null;
  needAssistanceTagName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PancakePageConfigInput {
  pageId: string;
  pageName: string | null;
  enabled: boolean;
  accessToken: string | null;
  pageAccessToken: string | null;
  channelName: string;
  productCode: string | null;
  product: Record<string, any> | null;
  warehouseId: string | null;
  needAssistanceTagId: string | null;
  needAssistanceTagName: string | null;
}

function trimOptional(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
}

function normalizeProduct(value: unknown): Record<string, any> | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'object') return value as Record<string, any>;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null;
  } catch {
    throw new Error('Inline product JSON không hợp lệ.');
  }
}

function productJson(value: Record<string, any> | null): string | null {
  return value ? JSON.stringify(value) : null;
}

function isMissingTableError(error: any): boolean {
  return error?.code === 'P2010' && /relation .* does not exist/i.test(error?.message || '');
}

export async function ensurePancakePageConfigsTable(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1 FROM "pancake_page_configs" LIMIT 1`;
    return;
  } catch (error: any) {
    if (!isMissingTableError(error)) {
      throw error;
    }
  }

  console.log('[Pancake] pancake_page_configs table missing; creating it now.');
  await prisma.$executeRaw`
    CREATE TABLE "pancake_page_configs" (
      "id" TEXT NOT NULL,
      "page_id" TEXT NOT NULL,
      "page_name" TEXT,
      "enabled" BOOLEAN NOT NULL DEFAULT true,
      "access_token" TEXT,
      "page_access_token" TEXT,
      "channel_name" TEXT NOT NULL DEFAULT 'pancake',
      "product_code" TEXT,
      "product" JSONB,
      "warehouse_id" TEXT,
      "need_assistance_tag_id" TEXT,
      "need_assistance_tag_name" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "pancake_page_configs_pkey" PRIMARY KEY ("id")
    );
  `;
  await prisma.$executeRaw`
    CREATE UNIQUE INDEX "pancake_page_configs_page_id_key" ON "pancake_page_configs"("page_id");
  `;
  console.log('[Pancake] pancake_page_configs table created.');
}

function pageDto(page: PancakePageConfigRow, productByCode: Map<string, any>) {
  const product = page.productCode ? productByCode.get(page.productCode) : null;
  return {
    id: page.id,
    pageId: page.pageId,
    pageName: page.pageName,
    enabled: page.enabled,
    channelName: page.channelName,
    productCode: page.productCode,
    product: page.product,
    warehouseId: page.warehouseId,
    productInfo: product
      ? {
          id: product.id,
          productCode: product.productCode,
          name: product.name,
          finalPrice: product.finalPrice == null ? null : Number(product.finalPrice),
          status: product.status,
        }
      : null,
    needAssistanceTagId: page.needAssistanceTagId,
    needAssistanceTagName: page.needAssistanceTagName,
    accessTokenSet: Boolean(page.accessToken),
    pageAccessTokenSet: Boolean(page.pageAccessToken),
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
  };
}

async function listPageDtos() {
  try {
    const pages = await prisma.$queryRaw<PancakePageConfigRow[]>`
      SELECT
        "id",
        "page_id" AS "pageId",
        "page_name" AS "pageName",
        "enabled",
        "access_token" AS "accessToken",
        "page_access_token" AS "pageAccessToken",
        "channel_name" AS "channelName",
        "product_code" AS "productCode",
        "product",
        "warehouse_id" AS "warehouseId",
        "need_assistance_tag_id" AS "needAssistanceTagId",
        "need_assistance_tag_name" AS "needAssistanceTagName",
        "created_at" AS "createdAt",
        "updated_at" AS "updatedAt"
      FROM "pancake_page_configs"
      ORDER BY "enabled" DESC, "created_at" ASC
    `;
    const productCodes = pages.map((page) => page.productCode).filter(Boolean) as string[];
    const products = productCodes.length
      ? await prisma.product.findMany({
          where: { productCode: { in: productCodes } },
          select: { id: true, productCode: true, name: true, finalPrice: true, status: true },
        })
      : [];
    const productByCode = new Map(products.map((product) => [product.productCode, product]));
    return pages.map((page) => pageDto(page, productByCode));
  } catch (error: any) {
    if (isMissingTableError(error)) {
      return [];
    }
    throw error;
  }
}

async function getPageById(id: string): Promise<PancakePageConfigRow | null> {
  try {
    const rows = await prisma.$queryRaw<PancakePageConfigRow[]>`
      SELECT
        "id",
        "page_id" AS "pageId",
        "page_name" AS "pageName",
        "enabled",
        "access_token" AS "accessToken",
        "page_access_token" AS "pageAccessToken",
        "channel_name" AS "channelName",
        "product_code" AS "productCode",
        "product",
        "warehouse_id" AS "warehouseId",
        "need_assistance_tag_id" AS "needAssistanceTagId",
        "need_assistance_tag_name" AS "needAssistanceTagName",
        "created_at" AS "createdAt",
        "updated_at" AS "updatedAt"
      FROM "pancake_page_configs"
      WHERE "id" = ${id}
      LIMIT 1
    `;
    return rows[0] || null;
  } catch (error: any) {
    if (isMissingTableError(error)) {
      return null;
    }
    throw error;
  }
}

async function getPageByPageId(pageId: string): Promise<PancakePageConfigRow | null> {
  try {
    const rows = await prisma.$queryRaw<PancakePageConfigRow[]>`
      SELECT
        "id",
        "page_id" AS "pageId",
        "page_name" AS "pageName",
        "enabled",
        "access_token" AS "accessToken",
        "page_access_token" AS "pageAccessToken",
        "channel_name" AS "channelName",
        "product_code" AS "productCode",
        "product",
        "warehouse_id" AS "warehouseId",
        "need_assistance_tag_id" AS "needAssistanceTagId",
        "need_assistance_tag_name" AS "needAssistanceTagName",
        "created_at" AS "createdAt",
        "updated_at" AS "updatedAt"
      FROM "pancake_page_configs"
      WHERE "page_id" = ${pageId}
      LIMIT 1
    `;
    return rows[0] || null;
  } catch (error: any) {
    if (isMissingTableError(error)) {
      return null;
    }
    throw error;
  }
}

export function buildInput(body: any, existing?: PancakePageConfigRow | null): PancakePageConfigInput {
  const pageId = trimOptional(body.pageId);
  if (!pageId && !existing) {
    throw new Error('Page ID là bắt buộc.');
  }

  return {
    pageId: pageId || existing?.pageId || '',
    pageName: trimOptional(body.pageName) ?? existing?.pageName ?? null,
    enabled: normalizeBoolean(body.enabled, existing?.enabled ?? true),
    accessToken: body.clearAccessToken ? null : trimOptional(body.accessToken) || existing?.accessToken || null,
    pageAccessToken: body.clearPageAccessToken ? null : trimOptional(body.pageAccessToken) || existing?.pageAccessToken || null,
    channelName: trimOptional(body.channelName) ?? existing?.channelName ?? (env.PANCAKE_CHANNEL_NAME || 'pancake'),
    productCode: trimOptional(body.productCode) ?? existing?.productCode ?? null,
    product: normalizeProduct(body.product) ?? existing?.product ?? null,
    warehouseId: body.warehouseId === undefined
      ? existing?.warehouseId ?? null
      : trimOptional(body.warehouseId) ?? null,
    needAssistanceTagId: trimOptional(body.needAssistanceTagId) ?? existing?.needAssistanceTagId ?? null,
    needAssistanceTagName:
      trimOptional(body.needAssistanceTagName) ?? existing?.needAssistanceTagName ?? (env.PANCAKE_NEED_ASSISTANCE_TAG_NAME || 'need help'),
  };
}

async function insertPage(input: PancakePageConfigInput) {
  await prisma.$executeRaw`
    INSERT INTO "pancake_page_configs" (
      "id",
      "page_id",
      "page_name",
      "enabled",
      "access_token",
      "page_access_token",
      "channel_name",
      "product_code",
      "product",
      "warehouse_id",
      "need_assistance_tag_id",
      "need_assistance_tag_name",
      "updated_at"
    )
    VALUES (
      ${randomUUID()},
      ${input.pageId},
      ${input.pageName},
      ${input.enabled},
      ${input.accessToken},
      ${input.pageAccessToken},
      ${input.channelName},
      ${input.productCode},
      CAST(${productJson(input.product)} AS jsonb),
      ${input.warehouseId},
      ${input.needAssistanceTagId},
      ${input.needAssistanceTagName},
      CURRENT_TIMESTAMP
    )
  `;
}

async function updatePage(id: string, input: PancakePageConfigInput) {
  await prisma.$executeRaw`
    UPDATE "pancake_page_configs"
    SET
      "page_id" = ${input.pageId},
      "page_name" = ${input.pageName},
      "enabled" = ${input.enabled},
      "access_token" = ${input.accessToken},
      "page_access_token" = ${input.pageAccessToken},
      "channel_name" = ${input.channelName},
      "product_code" = ${input.productCode},
      "product" = CAST(${productJson(input.product)} AS jsonb),
      "warehouse_id" = ${input.warehouseId},
      "need_assistance_tag_id" = ${input.needAssistanceTagId},
      "need_assistance_tag_name" = ${input.needAssistanceTagName},
      "updated_at" = CURRENT_TIMESTAMP
    WHERE "id" = ${id}
  `;
}

pancakeRouter.get('/quick-replies', async (_req, res) => {
  try {
    return ok(res, { presets: await listQuickReplyMedia() });
  } catch (error: any) {
    return fail(res, 'GET_QUICK_REPLY_MEDIA_FAILED', error.message || 'Không lấy được ảnh quick reply.', 500);
  }
});

pancakeRouter.put('/quick-replies/images', quickReplyImageUpload.array('images', 30), async (req, res) => {
  try {
    const command = String(req.body.command || '').trim().toLowerCase();
    const imageUrls = await replaceQuickReplyImages(command, (req.files as Express.Multer.File[]) || []);
    return ok(res, { command, imageUrls });
  } catch (error: any) {
    return fail(res, 'SAVE_QUICK_REPLY_MEDIA_FAILED', error.message || 'Không lưu được ảnh quick reply.');
  }
});

pancakeRouter.get('/pages', async (_req, res) => {
  try {
    return ok(res, { pages: await listPageDtos() });
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy cấu hình Pancake:', error);
    return fail(res, 'GET_PANCAKE_PAGES_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

pancakeRouter.post('/pages', async (req, res) => {
  try {
    const input = buildInput(req.body || {});
    const existing = await getPageByPageId(input.pageId);
    if (existing) {
      await updatePage(existing.id, input);
      invalidatePancakeRuntimeCache(input.pageId);
    } else {
      await insertPage(input);
      invalidatePancakeRuntimeCache(input.pageId);
    }

    return ok(res, { pages: await listPageDtos() }, 201);
  } catch (error: any) {
    console.error('❌ Lỗi khi lưu cấu hình Pancake:', error);
    return fail(res, 'SAVE_PANCAKE_PAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

pancakeRouter.put('/pages/:id', async (req, res) => {
  try {
    const existing = await getPageById(req.params.id);
    if (!existing) {
      return fail(res, 'PANCAKE_PAGE_NOT_FOUND', 'Không tìm thấy cấu hình page.', 404);
    }

    const input = buildInput(req.body || {}, existing);
    await updatePage(req.params.id, input);
    invalidatePancakeRuntimeCache(existing.pageId);

    return ok(res, { pages: await listPageDtos() });
  } catch (error: any) {
    console.error('❌ Lỗi khi cập nhật cấu hình Pancake:', error);
    return fail(res, 'UPDATE_PANCAKE_PAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

pancakeRouter.delete('/pages/:id', async (req, res) => {
  try {
    const existing = await getPageById(req.params.id);
    if (!existing) {
      return fail(res, 'PANCAKE_PAGE_NOT_FOUND', 'Không tìm thấy cấu hình page.', 404);
    }

    await prisma.$executeRaw`DELETE FROM "pancake_page_configs" WHERE "id" = ${req.params.id}`;
    invalidatePancakeRuntimeCache(existing.pageId);

    return ok(res, { pages: await listPageDtos() });
  } catch (error: any) {
    console.error('❌ Lỗi khi xoá cấu hình Pancake:', error);
    return fail(res, 'DELETE_PANCAKE_PAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

export default pancakeRouter;
