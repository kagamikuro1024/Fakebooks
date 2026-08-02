import axios from 'axios';
import { ProductDTO } from '@fakebook/shared';
import prisma from '../../lib/prisma';
import { env } from '../../config/env';
import { aiGateway } from '../ai-gateway';
import {
  addCustomerNote,
  fetchMessages,
  generatePageAccessToken,
  listTags,
  listConversations,
  replyInbox,
  replyInboxImages,
  sendMessage,
  updateConversationTag,
  PancakeInboundMessage,
  PancakeConversation,
} from './pancake.client';
import { cancelPosOrder, createPosOrder, getPosOrder, listPosInventory, posStreetAddress, resolvePosGeoIds } from './pancake-pos.client';
import { confirmExpiredOrderDraft, findExpiredOrderDrafts, getActiveOrderWorkflowState, maybeHandleOrderWorkflow, OrderWorkflowResult } from '../orders/order-workflow.service';
import { getQuickReplyImageUrls } from './quick-reply-media';

const POLL_INTERVAL_MS = Math.max(250, env.PANCAKE_POLL_INTERVAL_MS);
const IS_ENABLED = env.PANCAKE_POLLING_ENABLED === 'true';
const REPLY_ENABLED = env.PANCAKE_REPLY_ENABLED === 'true';
const ASYNC_ACK_ENABLED = env.PANCAKE_ASYNC_ACK_ENABLED === 'true';
const ASYNC_ACK_DELAY_MS = Math.max(0, env.PANCAKE_ASYNC_ACK_DELAY_MS);
const ASYNC_ACK_MESSAGE = env.PANCAKE_ASYNC_ACK_MESSAGE.trim();
const PROCESS_BACKLOG = env.PANCAKE_PROCESS_BACKLOG === 'true';
const SERVICE_STARTED_AT_MS = Date.now();

interface PancakePageConfig {
  pageId: string;
  pageName?: string;
  pageAccessToken: string;
  accessToken: string;
  channelName: string;
  productCode: string;
  product: Partial<ProductDTO> | null;
  warehouseId: string;
  needAssistanceTagId: string;
  needAssistanceTagName: string;
}

let timer: NodeJS.Timeout | null = null;
let isRunning = false;
let warnedMissingPageConfig = false;
let warnedDbPageConfigLoad = false;
const initialPollCompletedByPage = new Map<string, boolean>();
const cachedPageAccessTokens = new Map<string, string>();
const cachedNeedAssistanceTagIds = new Map<string, string | number>();
const cachedTagIds = new Map<string, string | number>();
const productContextCache = new Map<string, ProductDTO[]>();

function parseJsonEnv<T>(raw: string, fallback: T): T {
  if (!raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch (err: any) {
    console.warn(`[Pancake] Invalid JSON env value: ${err.message}`);
    return fallback;
  }
}

function normalizePageConfig(raw: any): PancakePageConfig | null {
  const pageId = String(raw?.pageId || raw?.page_id || raw?.id || '').trim();
  if (!pageId) return null;
  return {
    pageId,
    pageName: String(raw?.pageName || raw?.page_name || '').trim() || undefined,
    pageAccessToken: String(raw?.pageAccessToken || raw?.page_access_token || '').trim(),
    accessToken: String(raw?.accessToken || raw?.access_token || '').trim(),
    channelName: String(raw?.channelName || raw?.channel_name || env.PANCAKE_CHANNEL_NAME || 'pancake').trim(),
    productCode: String(raw?.productCode || raw?.product_code || '').trim(),
    product: raw?.product && typeof raw.product === 'object' ? raw.product : null,
    warehouseId: String(raw?.warehouseId || raw?.warehouse_id || '').trim(),
    needAssistanceTagId: String(raw?.needAssistanceTagId || raw?.need_assistance_tag_id || env.PANCAKE_NEED_ASSISTANCE_TAG_ID || '').trim(),
    needAssistanceTagName: String(raw?.needAssistanceTagName || raw?.need_assistance_tag_name || env.PANCAKE_NEED_ASSISTANCE_TAG_NAME || 'need help').trim(),
  };
}

function buildPageConfigs(): PancakePageConfig[] {
  const parsed = parseJsonEnv<any>(env.PANCAKE_PAGES_JSON, null);
  const rawPages: any[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.pages) ? parsed.pages : [];
  const pages = rawPages.map(normalizePageConfig).filter((page): page is PancakePageConfig => !!page);
  if (pages.length > 0) return pages;

  const fallback = normalizePageConfig({
    pageId: env.PANCAKE_PAGE_ID,
    pageAccessToken: env.PANCAKE_PAGE_ACCESS_TOKEN,
    accessToken: env.PANCAKE_ACCESS_TOKEN,
    channelName: env.PANCAKE_CHANNEL_NAME,
    productCode: env.PANCAKE_PRODUCT_CODE,
    product: parseJsonEnv<Record<string, any> | null>(env.PANCAKE_PRODUCT_JSON, null),
    warehouseId: '',
    needAssistanceTagId: env.PANCAKE_NEED_ASSISTANCE_TAG_ID,
    needAssistanceTagName: env.PANCAKE_NEED_ASSISTANCE_TAG_NAME,
  });
  return fallback ? [fallback] : [];
}

const PAGE_CONFIGS = buildPageConfigs();
const PAGE_CONFIG_BY_ID = new Map(PAGE_CONFIGS.map((page) => [page.pageId, page]));

async function getPageConfigs(): Promise<PancakePageConfig[]> {
  try {
    const rows = await prisma.$queryRaw<
      {
        pageId: string;
        pageName: string | null;
        pageAccessToken: string | null;
        accessToken: string | null;
        channelName: string;
        productCode: string | null;
        product: Record<string, any> | null;
        warehouseId: string | null;
        needAssistanceTagId: string | null;
        needAssistanceTagName: string | null;
      }[]
    >`
      SELECT
        "page_id" AS "pageId",
        "page_name" AS "pageName",
        "page_access_token" AS "pageAccessToken",
        "access_token" AS "accessToken",
        "channel_name" AS "channelName",
        "product_code" AS "productCode",
        "product",
        "warehouse_id" AS "warehouseId",
        "need_assistance_tag_id" AS "needAssistanceTagId",
        "need_assistance_tag_name" AS "needAssistanceTagName"
      FROM "pancake_page_configs"
      WHERE "enabled" = true
      ORDER BY "created_at" ASC
    `;
    const pages = rows
      .map((row) =>
        normalizePageConfig({
          pageId: row.pageId,
          pageName: row.pageName,
          pageAccessToken: row.pageAccessToken,
          accessToken: row.accessToken,
          channelName: row.channelName,
          productCode: row.productCode,
          product: row.product,
          warehouseId: row.warehouseId,
          needAssistanceTagId: row.needAssistanceTagId,
          needAssistanceTagName: row.needAssistanceTagName,
        })
      )
      .filter((page): page is PancakePageConfig => !!page);

    if (pages.length > 0) return pages;
  } catch (err: any) {
    if (!warnedDbPageConfigLoad) {
      console.warn(`[Pancake] Could not load DB page configs; falling back to env config. ${err.message}`);
      warnedDbPageConfigLoad = true;
    }
  }

  return PAGE_CONFIGS;
}

async function getConversationPage(conversation: { metadata?: any }): Promise<PancakePageConfig | null> {
  const pageId = String((conversation.metadata as Record<string, any> | null)?.pancakePageId || '').trim();
  const pages = await getPageConfigs();
  return (pageId && pages.find((page) => page.pageId === pageId)) || PAGE_CONFIG_BY_ID.get(pageId) || pages[0] || PAGE_CONFIGS[0] || null;
}

function normalizeProductDTO(raw: Partial<ProductDTO> & Record<string, any>): ProductDTO | null {
  const productCode = String(raw.productCode || raw.product_code || raw.id || '').trim();
  const name = String(raw.name || raw.product_name || raw['Tên sản phẩm'] || '').trim();
  if (!productCode || !name) return null;
  return {
    id: String(raw.id || productCode),
    productCode,
    name,
    imageUrl: raw.imageUrl ?? raw.image_url ?? null,
    imageSource: (raw.imageSource || raw.image_source || 'NONE') as ProductDTO['imageSource'],
    quantity: Number(raw.quantity ?? raw['Số lượng'] ?? 1) || 0,
    status: raw.status ?? raw['Trạng thái'] ?? 'Còn hàng',
    description: raw.description ?? raw['Mô tả'] ?? null,
    price: raw.price == null ? null : Number(raw.price),
    discountPercent: raw.discountPercent == null ? null : Number(raw.discountPercent),
    finalPrice: raw.finalPrice == null ? (raw.final_price == null ? null : Number(raw.final_price)) : Number(raw.finalPrice),
    brand: raw.brand ?? raw['Thương hiệu'] ?? null,
    warranty: raw.warranty ?? raw['Hạn bảo hành'] ?? null,
    dimensions: raw.dimensions ?? raw['Kích thước'] ?? null,
    color: raw.color ?? raw['Màu sắc'] ?? null,
    source: raw.source ?? 'pancake-page',
    productUrl: raw.productUrl ?? raw.product_url ?? null,
  };
}

function prismaProductToDTO(product: any): ProductDTO {
  return {
    id: product.id,
    productCode: product.productCode,
    name: product.name,
    imageUrl: product.imageUrl,
    imageSource: product.imageSource,
    quantity: product.quantity,
    status: product.status,
    description: product.description,
    price: product.price == null ? null : Number(product.price),
    discountPercent: product.discountPercent == null ? null : Number(product.discountPercent),
    finalPrice: product.finalPrice == null ? null : Number(product.finalPrice),
    brand: product.brand,
    warranty: product.warranty,
    dimensions: product.dimensions,
    color: product.color,
    source: product.source,
    productUrl: product.productUrl,
  };
}

async function getProductContext(page: PancakePageConfig): Promise<ProductDTO[]> {
  if (productContextCache.has(page.pageId)) return productContextCache.get(page.pageId) || [];

  const inline = page.product ? normalizeProductDTO(page.product as any) : null;
  if (inline) {
    productContextCache.set(page.pageId, [inline]);
    return [inline];
  }

  if (!page.productCode) {
    productContextCache.set(page.pageId, []);
    return [];
  }

  const product = await prisma.product.findFirst({
    where: { OR: [{ id: page.productCode }, { productCode: page.productCode }] },
  });
  if (!product) {
    console.warn(`[Pancake] Product not found for page ${page.pageId}: ${page.productCode}`);
    productContextCache.set(page.pageId, []);
    return [];
  }

  const dto = prismaProductToDTO(product);
  productContextCache.set(page.pageId, [dto]);
  return [dto];
}

async function getPageAccessToken(page: PancakePageConfig, refresh = false): Promise<string | null> {
  if (refresh) cachedPageAccessTokens.delete(page.pageId);
  const cached = cachedPageAccessTokens.get(page.pageId);
  if (cached) return cached;

  if (page.pageAccessToken) {
    cachedPageAccessTokens.set(page.pageId, page.pageAccessToken);
    return page.pageAccessToken;
  }

  const userAccessToken = page.accessToken;
  if (!userAccessToken) {
    console.warn(`[Pancake] No access token configured for page ${page.pageId}; cannot generate page access token.`);
    return null;
  }

  try {
    const token = await generatePageAccessToken(page.pageId, userAccessToken);
    cachedPageAccessTokens.set(page.pageId, token);
    console.log(`[Pancake] Generated page access token successfully for page ${page.pageId}.`);
    return token;
  } catch (err: any) {
    console.error(`[Pancake] Failed to generate page access token for page ${page.pageId}:`, err.message);
    return null;
  }
}

export function invalidatePancakeRuntimeCache(pageId?: string) {
  if (!pageId) {
    cachedPageAccessTokens.clear();
    cachedNeedAssistanceTagIds.clear();
    cachedTagIds.clear();
    productContextCache.clear();
    return;
  }

  cachedPageAccessTokens.delete(pageId);
  cachedNeedAssistanceTagIds.delete(pageId);
  for (const key of cachedTagIds.keys()) {
    if (key.startsWith(`${pageId}:`)) cachedTagIds.delete(key);
  }
  productContextCache.delete(pageId);
}

export function invalidatePageAccessToken() {
  invalidatePancakeRuntimeCache();
}

function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function pancakeConversationNeedsAssistance(
  tags: Array<{ id?: string | number; text?: string; name?: string } | null> | undefined,
  configuredName: string,
  configuredId?: string | number | null
): boolean {
  const names = new Set([configuredName, 'need help', 'need assistance', 'cần hỗ trợ'].map(normalizeLabel));
  const wantedId = String(configuredId ?? '').trim();
  return (tags || []).some((tag) => tag != null && (
    (wantedId && String(tag.id ?? '') === wantedId)
    || names.has(normalizeLabel(String(tag.text || tag.name || '')))
  ));
}

async function markNeedAssistanceTagPending(conversationId: string | undefined): Promise<void> {
  if (!conversationId) return;
  const current = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { metadata: true } });
  const metadata = (current?.metadata as Record<string, any> | null) || {};
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { metadata: { ...metadata, pancakeNeedAssistanceTagPending: true } },
  });
}

async function resolveTagId(page: PancakePageConfig, pageAccessToken: string, name: string): Promise<string | number | null> {
  const key = `${page.pageId}:${normalizeLabel(name)}`;
  const cached = cachedTagIds.get(key);
  if (cached != null) return cached;

  const tags = await listTags(page.pageId, pageAccessToken);
  for (const tag of tags) {
    const label = String(tag.text || tag.name || '');
    if (label) cachedTagIds.set(`${page.pageId}:${normalizeLabel(label)}`, tag.id);
  }
  return cachedTagIds.get(key) ?? null;
}

export function pancakePriceTag(tags: string[]): 'Chốt 99k pD' | 'T 99k pD' | null {
  return tags.includes('chot') ? 'Chốt 99k pD' : tags.includes('mua') ? 'T 99k pD' : null;
}

async function syncPancakeSalesTag(
  page: PancakePageConfig,
  conversation: { id: string; externalId: string | null },
  pageAccessToken: string,
  tags: string[]
): Promise<void> {
  if (!conversation.externalId) return;
  const desired = tags.includes('chot') ? 'chot' : tags.includes('mua') ? 'mua' : null;
  if (!desired) return;
  const desiredPriceTag = pancakePriceTag(tags);

  const state = await prisma.conversation.findUnique({ where: { id: conversation.id }, select: { metadata: true } });
  const metadata = (state?.metadata as Record<string, any> | null) || {};
  const current = String(metadata.pancakeSalesTag || '');
  const currentPriceTag = String(metadata.pancakePriceTag || '');
  if ((current === desired && currentPriceTag === desiredPriceTag) || (current === 'chot' && desired === 'mua')) return;

  try {
    let syncedSalesTag = current;
    let syncedPriceTag = currentPriceTag;
    if (current !== desired) {
      const desiredId = await resolveTagId(page, pageAccessToken, desired);
      if (desiredId == null) {
        console.warn(`[Pancake] Tag "${desired}" not found on page ${page.pageId}.`);
      } else {
        if (desired === 'chot') {
          const muaId = await resolveTagId(page, pageAccessToken, 'mua');
          if (muaId != null) await updateConversationTag(page.pageId, conversation.externalId, pageAccessToken, muaId, 'remove');
        }
        await updateConversationTag(page.pageId, conversation.externalId, pageAccessToken, desiredId, 'add');
        syncedSalesTag = desired;
      }
    }

    if (desiredPriceTag && currentPriceTag !== desiredPriceTag) {
      const desiredId = await resolveTagId(page, pageAccessToken, desiredPriceTag);
      if (desiredId == null) {
        console.warn(`[Pancake] Tag "${desiredPriceTag}" not found on page ${page.pageId}.`);
      } else {
        const stale = desiredPriceTag === 'Chốt 99k pD' ? 'T 99k pD' : 'Chốt 99k pD';
        const staleId = await resolveTagId(page, pageAccessToken, stale);
        if (staleId != null) await updateConversationTag(page.pageId, conversation.externalId, pageAccessToken, staleId, 'remove');
        await updateConversationTag(page.pageId, conversation.externalId, pageAccessToken, desiredId, 'add');
        syncedPriceTag = desiredPriceTag;
      }
    }

    if (syncedSalesTag !== current || syncedPriceTag !== currentPriceTag) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { metadata: { ...metadata, pancakeSalesTag: syncedSalesTag, pancakePriceTag: syncedPriceTag } },
      });
    }
  } catch (err: any) {
    console.error(`[Pancake] Failed to sync sales tag for ${conversation.externalId}:`, err.message);
  }
}

async function resolveNeedAssistanceTagId(page: PancakePageConfig, pageAccessToken: string): Promise<string | number | null> {
  if (page.needAssistanceTagId) return page.needAssistanceTagId;
  const cached = cachedNeedAssistanceTagIds.get(page.pageId);
  if (cached != null) return cached;

  try {
    const tags = await listTags(page.pageId, pageAccessToken);
    const names = new Set([page.needAssistanceTagName, 'need help', 'need assistance', 'cần hỗ trợ'].map(normalizeLabel));
    const match = tags.find((tag) => {
      const label = String(tag.text || tag.name || '');
      return label && names.has(normalizeLabel(label));
    });
    if (!match) {
      console.warn(`[Pancake] Need-assistance tag not found on page ${page.pageId}: "${page.needAssistanceTagName}".`);
      return null;
    }
    cachedNeedAssistanceTagIds.set(page.pageId, match.id);
    return match.id;
  } catch (err: any) {
    console.error(`[Pancake] Failed to list tags for page ${page.pageId}:`, err.message);
    return null;
  }
}

export async function setPancakeConversationNeedAssistance(
  conversation: { id?: string; externalId: string | null; customerName?: string | null; metadata?: any },
  enabled: boolean,
  reason?: string | null
): Promise<boolean> {
  if (!conversation.externalId) return true;
  if (enabled) await markNeedAssistanceTagPending(conversation.id);

  const page = await getConversationPage(conversation);
  if (!page) return false;

  const token = await getPageAccessToken(page);
  if (!token) return false;

  const tagId = await resolveNeedAssistanceTagId(page, token);
  if (tagId != null) {
    try {
      await updateConversationTag(page.pageId, conversation.externalId, token, tagId, enabled ? 'add' : 'remove');
      console.log(`[Pancake] ${enabled ? 'Enabled' : 'Disabled'} need assistance for ${conversation.externalId} on page ${page.pageId}${reason ? ` (${reason})` : ''}.`);
    } catch (err: any) {
      console.error(`[Pancake] Failed to update need assistance for ${conversation.externalId}:`, err.message);
      return false;
    }
  } else {
    return false;
  }

  if (!enabled) return true;

  const metadata = (conversation.metadata as Record<string, any> | null) || {};
  const pageCustomerId = String(metadata.pancakePageCustomerId || '').trim();
  const turnStartedAt = String(metadata.pancakeBotTurnStartedAt || '').trim();
  if (!conversation.id || !pageCustomerId || !turnStartedAt) return true;

  try {
    const messages = await prisma.message.findMany({
      where: {
        conversationId: conversation.id,
        senderType: { in: ['CUSTOMER', 'AI'] },
        createdAt: { gte: new Date(turnStartedAt) },
      },
      orderBy: { createdAt: 'asc' },
    });
    await addCustomerNote(
      page.pageId,
      pageCustomerId,
      token,
      buildHandoffNote(conversation.customerName || 'Khách hàng', reason, messages)
    );
    console.log(`[Pancake] Added current-turn handoff note for ${conversation.externalId}.`);
  } catch (err: any) {
    console.error(`[Pancake] Failed to add handoff note for ${conversation.externalId}:`, err.message);
  }
  return true;
}

function stripHtml(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export function pancakeCustomerAddressing(reply: string): string {
  return reply.replace(/\bMình\b/g, 'Anh/chị').replace(/\bmình\b/g, 'anh/chị');
}

function isCustomerMessage(owner: { customerId?: string | null }, msg: PancakeInboundMessage): boolean {
  return Boolean(owner.customerId) && String(msg.from?.id || '') === String(owner.customerId);
}

export function latestPancakeCustomerMessageId(
  owner: { customerId?: string | null },
  messages: PancakeInboundMessage[]
): string | null {
  return [...messages]
    .filter((message) => isCustomerMessage(owner, message))
    .sort((a, b) => compareInsertedAt(a.inserted_at, b.inserted_at))
    .at(-1)?.id || null;
}

export function pancakeConversationHistory(
  owner: { customerId?: string | null },
  messages: PancakeInboundMessage[],
  currentMessageId: string
) {
  const sorted = [...messages].sort((a, b) => compareInsertedAt(a.inserted_at, b.inserted_at));
  const currentIndex = sorted.findIndex((message) => message.id === currentMessageId);
  return sorted.slice(0, currentIndex < 0 ? sorted.length : currentIndex).flatMap((message) => {
    const content = stripHtml(message.original_message || message.message || '');
    return content ? [{
      role: isCustomerMessage(owner, message) ? ('customer' as const) : ('assistant' as const),
      content,
    }] : [];
  });
}

function isImageAttachment(att: any): boolean {
  if (!att) return false;
  const type = String(att.type || '').toLowerCase();
  return type === 'photo' || type === 'image' || String(att.mime_type || '').startsWith('image/');
}

async function downloadImage(url: string): Promise<{ buffer: Buffer; mimetype: string; filename: string } | null> {
  try {
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxContentLength: 8 * 1024 * 1024,
      headers: { Accept: 'image/*' },
    });
    const buffer = Buffer.from(response.data);
    const contentType = String(response.headers['content-type'] || 'image/jpeg');
    const ext = contentType.split('/')[1] || 'jpg';
    return { buffer, mimetype: contentType, filename: `pancake_image.${ext}` };
  } catch (err: any) {
    console.error(`[Pancake] Failed to download image ${url}:`, err.message);
    return null;
  }
}

function insertedAtMs(value: string | number | null | undefined): number | null {
  if (!value) return null;
  const raw = String(value).trim();
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const numeric = Number(raw);
    return numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function compareInsertedAt(left: string | number | null | undefined, right: string | number | null | undefined): number {
  const leftMs = insertedAtMs(left);
  const rightMs = insertedAtMs(right);
  if (leftMs != null && rightMs != null) return leftMs - rightMs;
  return String(left || '').localeCompare(String(right || ''));
}

function isInsertedAfter(value: string | number | null | undefined, cursor: string): boolean {
  return compareInsertedAt(value, cursor) > 0;
}

function newestInsertedAt(messages: PancakeInboundMessage[]): string | null {
  let newest: string | null = null;
  for (const msg of messages) {
    if (!msg.inserted_at) continue;
    if (!newest || compareInsertedAt(msg.inserted_at, newest) > 0) {
      newest = msg.inserted_at;
    }
  }
  return newest;
}

function newestInsertedAtAtOrBefore(messages: PancakeInboundMessage[], cursorMs: number): string | null {
  let newest: string | null = null;
  for (const msg of messages) {
    const msgMs = insertedAtMs(msg.inserted_at);
    if (msgMs == null || msgMs > cursorMs) continue;
    if (!newest || compareInsertedAt(msg.inserted_at, newest) > 0) {
      newest = msg.inserted_at;
    }
  }
  return newest;
}

async function upsertPancakeConversation(page: PancakePageConfig, pancakeConv: PancakeConversation) {
  const externalId = pancakeConv.id;
  const customer = pancakeConv.from || { id: '', name: 'Khách hàng' };

  const existing = await prisma.conversation.findFirst({
    where: {
      externalId,
      metadata: { path: ['pancakePageId'], equals: page.pageId },
    },
  });

  if (existing) {
    const metadata = (existing.metadata as Record<string, any> | null) || {};
    const remoteTagsAvailable = Array.isArray(pancakeConv.tags);
    const needsAssistance = remoteTagsAvailable && pancakeConversationNeedsAssistance(
      pancakeConv.tags,
      page.needAssistanceTagName,
      page.needAssistanceTagId
    );
    const resumedByPancake = remoteTagsAvailable
      && existing.status === 'HUMAN'
      && !needsAssistance
      && metadata.pancakeNeedAssistanceTagPending !== true;
    const remoteSalesTag = (pancakeConv.tags || []).some((tag) => normalizeLabel(String(tag?.text || tag?.name || '')) === 'chot')
      ? 'chot'
      : (pancakeConv.tags || []).some((tag) => normalizeLabel(String(tag?.text || tag?.name || '')) === 'mua')
        ? 'mua'
        : null;
    return prisma.conversation.update({
      where: { id: existing.id },
      data: {
        fakeUserId: customer.id || existing.fakeUserId,
        customerName: customer.name || existing.customerName,
        status: needsAssistance ? 'HUMAN' : resumedByPancake ? 'BOT' : existing.status,
        handoffReason: needsAssistance ? existing.handoffReason || 'PANCAKE_TAG' : resumedByPancake ? null : existing.handoffReason,
        metadata: {
          ...metadata,
          pancakePageId: page.pageId,
          pancakeChannelName: page.channelName,
          pancakeConversationId: externalId,
          pancakePageCustomerId: customer.page_customer_id || metadata.pancakePageCustomerId || null,
          pancakeProductCode: page.productCode || (page.product as any)?.productCode || null,
          pancakeWarehouseId: page.warehouseId || null,
          ...(needsAssistance ? { pancakeNeedAssistanceTagPending: false } : {}),
          ...(remoteTagsAvailable ? { pancakeSalesTag: remoteSalesTag } : {}),
          ...(resumedByPancake ? { pancakeBotTurnStartedAt: new Date().toISOString() } : {}),
        },
      },
    });
  }

  const nowIso = new Date().toISOString();
  const needsAssistance = pancakeConversationNeedsAssistance(
    pancakeConv.tags,
    page.needAssistanceTagName,
    page.needAssistanceTagId
  );
  return prisma.conversation.create({
    data: {
      externalId,
      fakeUserId: customer.id,
      customerName: customer.name || 'Khách hàng',
      status: needsAssistance ? 'HUMAN' : 'BOT',
      handoffReason: needsAssistance ? 'PANCAKE_TAG' : null,
      lastMessage: pancakeConv.snippet || 'Cuộc hội thoại từ Pancake',
      metadata: {
        pancakePageId: page.pageId,
        pancakeChannelName: page.channelName,
        pancakeConversationId: externalId,
        pancakePageCustomerId: customer.page_customer_id || null,
        pancakeBotTurnStartedAt: nowIso,
        pancakeProductCode: page.productCode || (page.product as any)?.productCode || null,
        pancakeWarehouseId: page.warehouseId || null,
        trackingStartedAt: nowIso,
        lastProcessedInsertedAt: new Date(0).toISOString(),
      },
    },
  });
}

interface AutomationResult {
  reply: string;
  confidence: number;
  handoff: boolean;
  handoffReason: string | null;
  tags: string[];
  retrievedProducts: any[];
  debug?: Record<string, any>;
}

interface AsyncAckController {
  cancel(): void;
  wasSent(): boolean;
}

function orderWorkflowToAutomationResult(result: OrderWorkflowResult): AutomationResult {
  return {
    reply: result.reply,
    confidence: result.confidence,
    handoff: result.handoff,
    handoffReason: result.handoffReason,
    tags: result.tags,
    retrievedProducts: result.products,
    debug: result.debug,
  };
}

function isPosPurchaseConfirmation(text: string): boolean {
  return /^(?:có|co|cos|yes|ok|okay|được|duoc|mua(?: ngay)?|chốt|chot)(?:\s|!|\.|$)/i.test(text.trim());
}

export function shouldRejectNonSalesIntent(intent: string | undefined, text: string): boolean {
  return intent === 'GENERAL_CHAT';
}

export function buildHandoffNote(
  customerName: string,
  reason: string | null | undefined,
  messages: Array<{ senderType: string; content: string }>
): string {
  const customerMessages = messages
    .filter((message) => message.senderType === 'CUSTOMER')
    .map((message) => message.content.trim())
    .filter(Boolean);
  return [
    `AI handoff — ${customerName}`,
    `Lý do: ${reason || 'Không rõ'}`,
    `Nhu cầu lượt này: ${customerMessages.join(' → ') || 'Chưa có nội dung'}`,
  ].join('\n');
}

function extractPosOrderDetails(text: string): { quantity?: number; phone?: string; address?: string } {
  const quantityMatch = text.match(/\b(\d{1,2})\s*(?:cái|chiếc|sp|sản phẩm)\b/i);
  const phone = text.match(/\b(0\d{9,10})\b/)?.[1];
  const address = text.match(/\b(?:về|tới|đến|ship\s+về|giao\s+về)\s+(.+?)(?:\s+(?:nhé|nha|ạ|a))?$/i)?.[1]?.trim();
  return {
    quantity: quantityMatch ? Number(quantityMatch[1]) : undefined,
    phone,
    address,
  };
}

export function posBundleCode(quantity: number | null | undefined, selectedCode = ''): 'TNG1' | 'TNG2' | null {
  if (selectedCode && !['TNG1', 'TNG2'].includes(selectedCode.toUpperCase())) return null;
  return quantity === 1 ? 'TNG1' : quantity === 2 ? 'TNG2' : null;
}

export function posProductCodes(value: string): string[] {
  const codes = value.split(',').map((code) => code.trim()).filter(Boolean);
  return codes.length && !codes.some((code) => code.toUpperCase() === 'TGN40') ? [...codes, 'TGN40'] : codes;
}

export function buildPosInventoryResult(response: any, allowedCodes: string[] = []): AutomationResult {
  const items = Array.isArray(response?.data) ? response.data : Array.isArray(response?.data?.data) ? response.data.data : [];
  const allowed = new Set(allowedCodes.map((code) => code.toLowerCase()));
  const products = items.map((item: any) => {
  const product = item?.product || {};
  const name = String(product.name || item?.name || '').trim();
  const productCode = String(item.display_id || product.display_id || item.id || '').trim();
  const price = Number(item.retail_price ?? 0);
    return {
    id: String(item.id || productCode),
    productCode,
    name,
    imageUrl: product.image || item.images?.[0] || null,
    imageSource: product.image || item.images?.[0] ? 'URL' : 'NONE',
    quantity: 1,
    status: 'Còn hàng',
    description: product.note_product || null,
    price: Number.isFinite(price) ? price : null,
    discountPercent: null,
    finalPrice: Number.isFinite(price) ? price : null,
    brand: null,
    warranty: null,
    dimensions: null,
    color: null,
    source: 'pancake-pos',
    productUrl: null,
    posVariationId: String(item.id || ''),
    posProductId: String(item.product_id || ''),
    posWarehouseId: String(item.product?.manipulation_warehouses?.[0] || ''),
    posVariationInfo: {
      name,
      retail_price: price,
      weight: item.weight || 0,
      fields: item.fields || null,
    },
  };
  }).filter((product: any) => product.name && (!allowed.size || allowed.has(product.productCode.toLowerCase()))).slice(0, 3);

  const lines = products.map((product: any, index: number) =>
    `${index + 1}. ${product.name} (${Number(product.finalPrice || 0).toLocaleString('vi-VN')}đ)`
  );
  const reply = products.length
    ? `Dạ shop đang có trên Pancake POS:\n\n${lines.join('\n')}\n\nMình muốn lấy mẫu nào ạ?`
    : 'Dạ em chưa tìm thấy sản phẩm phù hợp trong kho Pancake POS ạ.';

  return {
    reply,
    confidence: 1,
    handoff: false,
    handoffReason: null,
    tags: ['mua'],
    retrievedProducts: products,
    debug: { source: 'pancake-pos-inventory', shopId: env.PANCAKE_POS_SHOP_ID },
  };
}

export async function submitConfirmedPosOrder(
  page: { pageId?: string; warehouseId?: string },
  conversation: { id: string; externalId: string | null; customerName: string | null },
  result: AutomationResult
): Promise<AutomationResult> {
  const order = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    select: { metadata: true },
  });
  const metadata = (order?.metadata as Record<string, any> | null) || {};
  const orderDraftId = String(result.debug?.orderDraftId || '').trim();
  if (metadata.pancakePosOrderId && metadata.pancakePosOrderDraftId === orderDraftId) return result;

  const phone = String(result.debug?.phone || '').trim();
  const address = String(result.debug?.address || '').trim();
  const products = result.retrievedProducts || [];
  const product = products[0] as any;
  const items = products.map((entry: any) => ({
    quantity: Math.max(1, Number(entry.quantity || 1)),
    variation_id: String(entry?.posVariationId || '').trim(),
    product_id: String(entry?.posProductId || '').trim(),
    variation_info: entry.posVariationInfo,
  }));
  if (!phone || !address || !items.length || items.some((item) => !item.variation_id || !item.product_id)) {
    throw new Error('Thiếu sản phẩm POS, số điện thoại hoặc địa chỉ giao hàng.');
  }

  const addressParts = result.debug?.addressValidation?.addressParts;
  const geoIds = result.debug?.addressValidation?.geoIds
    || (addressParts?.province ? await resolvePosGeoIds(addressParts) : {});
  const streetAddress = posStreetAddress(address, addressParts);
  const response = await createPosOrder({
    bill_full_name: conversation.customerName || 'Khách hàng',
    bill_phone_number: phone,
    conversation_id: conversation.externalId || conversation.id,
    page_id: page.pageId || undefined,
    items,
    shipping_address: {
      address: streetAddress,
      full_address: streetAddress,
      full_name: conversation.customerName || 'Khách hàng',
      phone_number: phone,
      ...geoIds,
    },
    warehouse_id: String(page.warehouseId || product.posWarehouseId || '').trim() || undefined,
    custom_id: `pancake-${orderDraftId || conversation.id}`,
  });
  const body = response?.data ?? response;
  const orderId = String(body?.id || body?.order_id || body?.order?.id || body?.data?.id || '').trim();
  if (!orderId) throw new Error('POS không trả về mã đơn hàng.');

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { metadata: { ...metadata, pancakePosOrderId: orderId, pancakePosOrderDraftId: orderDraftId } },
  });
  return {
    ...result,
    reply: `${result.reply}\n\nMã đơn POS: ${orderId}`,
    debug: { ...result.debug, posOrderId: orderId },
  };
}

const CANCELLABLE_POS_STATUSES = new Set([0, 17, 11, 12, 13, 20, 1, 8, 9]);
const POS_ORDER_STATUSES = new Set([...CANCELLABLE_POS_STATUSES, 2, 3, 16, 4, 15, 5, 6, 7]);

export function canCancelPosOrder(status: unknown): boolean {
  const value = Number(status);
  return Number.isInteger(value) && CANCELLABLE_POS_STATUSES.has(value);
}

function isCancellationRequest(text: string): boolean {
  const normalized = normalizeLabel(text);
  return /\b(huy don|khong lay nua|khong nhan nua)\b/.test(normalized);
}

function isUnhappyAfterCancellationDenial(text: string): boolean {
  const normalized = normalizeLabel(text);
  return /\b(van muon huy|khong dong y|khong chap nhan|khong hai long|buc minh)\b/.test(normalized);
}

async function handlePosCancellation(
  conversation: { id: string },
  metadata: Record<string, any>
): Promise<AutomationResult | null> {
  const orderId = String(metadata.pancakePosOrderId || '').trim();
  if (!orderId) return null;

  const response = await getPosOrder(orderId);
  const order = response?.data ?? response;
  const status = Number(order?.status);
  if (!POS_ORDER_STATUSES.has(status)) {
    return {
      reply: 'Dạ hiện em chưa kiểm tra được trạng thái vận chuyển của đơn. Em chuyển nhân viên kiểm tra giúp mình ngay ạ.',
      confidence: 1,
      handoff: true,
      handoffReason: 'ORDER_STATUS_UNVERIFIED',
      tags: ['chot', 'need help'],
      retrievedProducts: [],
      debug: { source: 'pancake-pos-cancellation', posOrderId: orderId, posStatus: order?.status },
    };
  }
  if (status === 6) {
    return {
      reply: `Dạ đơn ${orderId} đã được hủy rồi ạ.`,
      confidence: 1,
      handoff: false,
      handoffReason: null,
      tags: ['chot'],
      retrievedProducts: [],
      debug: { source: 'pancake-pos-cancellation', posOrderId: orderId, posStatus: status },
    };
  }

  if (canCancelPosOrder(status)) {
    await cancelPosOrder(orderId);
    return {
      reply: `Dạ em đã hủy đơn ${orderId} giúp mình rồi ạ.`,
      confidence: 1,
      handoff: false,
      handoffReason: null,
      tags: ['chot'],
      retrievedProducts: [],
      debug: { source: 'pancake-pos-cancellation', posOrderId: orderId, previousPosStatus: status, posStatus: 6 },
    };
  }

  const escalate = Boolean(metadata.pancakeCancellationDeniedAt);
  if (!escalate) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { metadata: { ...metadata, pancakeCancellationDeniedAt: new Date().toISOString() } },
    });
  }
  return {
    reply: escalate
      ? 'Dạ em rất tiếc vì mình vẫn chưa hài lòng. Em chuyển nhân viên hỗ trợ trực tiếp cho mình ngay ạ.'
      : 'Dạ em xin lỗi, đơn đã được đơn vị vận chuyển gửi đi nên shop không thể hủy trên hệ thống nữa ạ.',
    confidence: 1,
    handoff: escalate,
    handoffReason: escalate ? 'ORDER_CANCEL_AFTER_SHIPMENT' : null,
    tags: escalate ? ['chot', 'need help'] : ['chot'],
    retrievedProducts: [],
    debug: { source: 'pancake-pos-cancellation', posOrderId: orderId, posStatus: status },
  };
}

function noopAsyncAck(): AsyncAckController {
  return {
    cancel() {},
    wasSent() {
      return false;
    },
  };
}

function scheduleAsyncAck(
  page: PancakePageConfig,
  conversation: { id: string; externalId: string | null },
  pageAccessToken: string,
  sourceMessageId: string,
  sourceType: 'text' | 'image'
): AsyncAckController {
  if (!REPLY_ENABLED || !ASYNC_ACK_ENABLED || !ASYNC_ACK_MESSAGE || !conversation.externalId) {
    return noopAsyncAck();
  }

  const reply = pancakeCustomerAddressing(ASYNC_ACK_MESSAGE);
  let cancelled = false;
  let sent = false;
  const timer = setTimeout(() => {
    if (cancelled) return;
    sent = true;
    void (async () => {
      try {
        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            senderType: 'AI',
            content: reply,
            messageType: 'text',
            metadata: { asyncAck: true, sourceMessageId, sourceType } as any,
          },
        });
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { lastMessage: reply },
        });
        await replyInbox(page.pageId, conversation.externalId || '', reply, pageAccessToken);
        console.log(`[Pancake] Sent async ack to ${conversation.externalId} on page ${page.pageId}`);
      } catch (err: any) {
        console.error(`[Pancake] Failed to send async ack to ${conversation.externalId}:`, err.message);
      }
    })();
  }, ASYNC_ACK_DELAY_MS);

  return {
    cancel() {
      cancelled = true;
      clearTimeout(timer);
    },
    wasSent() {
      return sent;
    },
  };
}

async function persistPancakeAutomationResult(
  page: PancakePageConfig,
  conversation: { id: string; externalId: string | null; status: string; fakeUserId: string | null; customerName: string | null },
  userMessage: string,
  result: AutomationResult,
  rawRequest: any,
  pageAccessToken: string,
  latencyMs = 0,
  sendProductImage = false
) {
  result.reply = pancakeCustomerAddressing(result.reply);
  await prisma.aiLog.create({
    data: {
      conversationId: conversation.id,
      userMessage,
      aiResponse: result.reply,
      confidence: result.confidence,
      handoff: result.handoff,
      handoffReason: result.handoffReason,
      retrievedProducts: result.retrievedProducts as any,
      rawRequest: rawRequest as any,
      rawResponse: result as any,
      latencyMs,
      errorCode: result.handoffReason === 'AI_SERVER_ERROR' ? 'AI_SERVER_ERROR' : null,
    },
  });

  const hasProducts = result.retrievedProducts && result.retrievedProducts.length > 0;
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderType: 'AI',
      content: result.reply,
      messageType: hasProducts ? 'product_cards' : 'text',
      metadata: {
        ...(hasProducts ? { products: result.retrievedProducts } : {}),
        ...(result.debug?.reaskField ? { reaskField: result.debug.reaskField } : {}),
      } as any,
    },
  });

  if (REPLY_ENABLED) {
    try {
      await replyInbox(page.pageId, conversation.externalId || '', result.reply, pageAccessToken);
      console.log(`[Pancake] Replied to ${conversation.externalId} on page ${page.pageId}`);
    } catch (err: any) {
      console.error(`[Pancake] Failed to send reply to ${conversation.externalId}:`, err.message);
    }
    const presetImages = result.debug?.quickReply
      ? await getQuickReplyImageUrls(String(result.debug.quickReply))
      : [];
    const productImages = sendProductImage
      ? result.retrievedProducts.map((product) => String(product.imageUrl || '')).filter(Boolean)
      : [];
    const imageUrls = [...new Set([...presetImages, ...productImages])].slice(0, 30);
    if (conversation.externalId && imageUrls.length) {
      try {
        await replyInboxImages(page.pageId, conversation.externalId, imageUrls, pageAccessToken);
      } catch (err: any) {
        console.error(`[Pancake] Failed to send product images to ${conversation.externalId}:`, err.message);
      }
    }
  }

  const isTransientError = result.handoff && result.handoffReason === 'AI_SERVER_ERROR';
  const finalStatus = result.handoff ? (isTransientError ? 'BOT' : 'HUMAN') : 'BOT';
  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: finalStatus,
      handoffReason: isTransientError ? null : (result.handoff ? result.handoffReason : null),
      lastMessage: result.reply,
    },
  });

  await syncPancakeSalesTag(page, updated, pageAccessToken, result.tags || []);

  if (result.handoff && !isTransientError) {
    await setPancakeConversationNeedAssistance(updated, true, result.handoffReason);
  }
}

async function handleTextMessage(
  page: PancakePageConfig,
  conversation: {
    id: string;
    externalId: string | null;
    status: string;
    fakeUserId: string | null;
    customerName: string | null;
    handoffReason?: string | null;
  },
  msg: PancakeInboundMessage,
  pageAccessToken: string,
  history: Array<{ role: 'customer' | 'assistant'; content: string }>,
  shouldReply: boolean
) {
  const text = stripHtml(msg.original_message || msg.message || '');
  if (!text) return;

  const alreadyExists = await prisma.message.findFirst({
    where: { conversationId: conversation.id, externalId: msg.id },
  });
  if (alreadyExists) return;

  const conversationState = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    select: { metadata: true },
  });
  const conversationMetadata = (conversationState?.metadata as Record<string, any> | null) || {};
  const posProduct = conversationMetadata.pancakePosProduct as ProductDTO | null;
  const posPurchaseConfirmation = Boolean(posProduct && isPosPurchaseConfirmation(text));

  const customerMessage = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      externalId: msg.id,
      senderType: 'CUSTOMER',
      content: text,
      messageType: 'text',
    },
  });

  const updatedMetadata: Record<string, any> = {
    ...conversationMetadata,
    pancakePageCustomerId: msg.from?.page_customer_id || conversationMetadata.pancakePageCustomerId || null,
    pancakeBotTurnStartedAt: conversationMetadata.pancakeBotTurnStartedAt || customerMessage.createdAt.toISOString(),
  };
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessage: text,
      metadata: updatedMetadata,
    },
  });

  if (!shouldReply) return;

  if (conversation.status !== 'BOT') {
    console.log(
      `[Pancake] Conversation ${conversation.externalId || conversation.id} is ${conversation.status}` +
        ` (handoff=${conversation.handoffReason || 'none'}); saved customer message, skipped AI reply.`
    );
    return;
  }

  const posEnabled = Boolean(env.PANCAKE_POS_API_KEY && env.PANCAKE_POS_SHOP_ID);
  if (
    posEnabled &&
    (isCancellationRequest(text) ||
      (updatedMetadata.pancakeCancellationDeniedAt && isUnhappyAfterCancellationDenial(text)))
  ) {
    const cancellation = await handlePosCancellation(conversation, updatedMetadata);
    if (cancellation) {
      await persistPancakeAutomationResult(
        page,
        conversation,
        text,
        cancellation,
        { source: 'pancake-pos-cancellation' },
        pageAccessToken
      );
      return;
    }
  }

  const orderWorkflowState = await getActiveOrderWorkflowState(conversation.id);
  const productContext = posEnabled ? [] : await getProductContext(page);
  const payload = {
    conversationId: conversation.id,
    customer: {
      id: conversation.fakeUserId || msg.from?.id || 'anonymous',
      name: conversation.customerName || msg.from?.name || 'Khách hàng',
    },
    channel: page.channelName,
    message: {
      id: msg.id,
      text,
      type: 'text' as const,
      timestamp: msg.inserted_at,
    },
    productContext,
    conversationHistory: history,
    businessRules: {
      allowCreateOrder: env.ORDER_FLOW_ENABLED === 'true',
      allowDiscountPromise: false,
      handoffWhenPhoneDetected: true,
      handoffWhenLowConfidence: true,
      minConfidence: env.AI_MIN_CONFIDENCE,
      activeOrderWorkflow: orderWorkflowState.active,
      activeOrderStatus: orderWorkflowState.status,
      activePosOrderId: String(updatedMetadata.pancakePosOrderId || '').trim() || null,
    },
  };

  const start = Date.now();
  const asyncAck = scheduleAsyncAck(page, conversation, pageAccessToken, msg.id, 'text');
  try {
    const result = await aiGateway.chat(payload);
    const intent = String(result.debug?.intent || result.debug?.classifiedIntent || '');
    if (shouldRejectNonSalesIntent(intent, text)) {
      await persistPancakeAutomationResult(
        page,
        conversation,
        text,
        {
          reply: 'Dạ em chỉ hỗ trợ tư vấn và mua các sản phẩm đang có trong kho shop ạ.',
          confidence: 1,
          handoff: false,
          handoffReason: null,
          tags: [],
          retrievedProducts: [],
          debug: { ...result.debug, source: 'sales-scope-guard' },
        },
        payload,
        pageAccessToken,
        Date.now() - start
      );
      return;
    }
    if (posEnabled && intent === 'PRODUCT_SEARCH') {
      const customerSearch = String(result.debug?.intentSearchQuery || text).trim();
      const posResult = buildPosInventoryResult(
        await listPosInventory({ search: customerSearch, pageNumber: 1, pageSize: 20 }),
        posProductCodes(page.productCode)
      );
      const latestState = await prisma.conversation.findUnique({
        where: { id: conversation.id },
        select: { metadata: true },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          metadata: {
            ...((latestState?.metadata as Record<string, any> | null) || {}),
            pancakePosProduct: posResult.retrievedProducts[0] || null,
          },
        },
      });
      await persistPancakeAutomationResult(
        page,
        conversation,
        text,
        posResult,
        { ...payload, source: 'pancake-pos-search' },
        pageAccessToken,
        Date.now() - start,
        true
      );
      return;
    }
    const posOrderDetails = posPurchaseConfirmation ? extractPosOrderDetails(text) : {};
    const requestedQuantity = posOrderDetails.quantity || result.debug?.orderSlots?.quantity;
    const bundleCode = posPurchaseConfirmation ? posBundleCode(requestedQuantity, posProduct?.productCode) : null;
    const bundleProduct = bundleCode && posProduct?.productCode !== bundleCode
      ? buildPosInventoryResult(
          await listPosInventory({ search: bundleCode, pageNumber: 1, pageSize: 20 }),
          [bundleCode]
        ).retrievedProducts[0]
      : null;
    const selectedPosProduct = bundleCode && posProduct?.productCode !== bundleCode ? bundleProduct : posProduct;
    const orderAiResult = posPurchaseConfirmation && selectedPosProduct
      ? {
          ...result,
          retrievedProducts: [selectedPosProduct],
          debug: {
            ...(result.debug || {}),
            intent: 'ORDER_INTENT',
            orderSlots: {
              ...(result.debug?.orderSlots || {}),
              isOrderTurn: true,
              productCode: selectedPosProduct.productCode,
              selectedProductIndex: 1,
              selectedProductName: selectedPosProduct.name,
              quantity: bundleCode ? 1 : requestedQuantity,
              phone: posOrderDetails.phone || result.debug?.orderSlots?.phone,
              address: posOrderDetails.address || result.debug?.orderSlots?.address,
              confidence: 1,
            },
          },
        }
      : result;
    const orderResult = await maybeHandleOrderWorkflow({
      conversation,
      text,
      allowStart: true,
      aiResult: orderAiResult,
    });
    let finalResult: AutomationResult = orderResult
      ? orderWorkflowToAutomationResult(orderResult)
      : result;
    if (orderResult?.debug?.orderWorkflow === 'confirmed') {
      try {
        finalResult = await submitConfirmedPosOrder(page, conversation, finalResult);
      } catch (error: any) {
        console.error(`[Pancake POS] Failed to create confirmed order: ${error.message}`);
        finalResult = {
          ...finalResult,
          reply: 'Dạ đơn đã đủ thông tin nhưng hệ thống POS chưa nhận được đơn. Em chuyển nhân viên kiểm tra và lên đơn giúp mình ngay ạ.',
          handoff: true,
          handoffReason: 'POS_ORDER_ERROR',
          tags: [...finalResult.tags, 'Lỗi tạo đơn POS'],
          debug: { ...finalResult.debug, posOrderError: error.message },
        };
      }
    }

    await persistPancakeAutomationResult(
      page,
      conversation,
      text,
      finalResult,
      orderResult
        ? { aiPayload: payload, aiResult: result, source: 'order-workflow', phase: 'ai_order_intent', asyncAckSent: asyncAck.wasSent() }
        : { ...payload, asyncAckSent: asyncAck.wasSent() },
      pageAccessToken,
      Date.now() - start,
      !orderResult && Boolean(finalResult.retrievedProducts?.length)
    );
  } finally {
    asyncAck.cancel();
  }
}

async function handleImageMessage(
  page: PancakePageConfig,
  conversation: {
    id: string;
    status: string;
    externalId: string | null;
    fakeUserId: string | null;
    customerName: string | null;
    handoffReason?: string | null;
  },
  msg: PancakeInboundMessage,
  pageAccessToken: string,
  history: Array<{ role: 'customer' | 'assistant'; content: string }>,
  shouldReply: boolean
) {
  const attachment = (msg.attachments || []).find(isImageAttachment);
  if (!attachment || !attachment.url) return;

  const alreadyExists = await prisma.message.findFirst({
    where: { conversationId: conversation.id, externalId: msg.id },
  });
  if (alreadyExists) return;

  const caption = stripHtml(msg.original_message || msg.message || '');
  const image = await downloadImage(attachment.url);
  if (!image) return;

  const customerMessage = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      externalId: msg.id,
      senderType: 'CUSTOMER',
      content: caption || '[Đã gửi một hình ảnh]',
      messageType: 'image',
      metadata: { imageUrl: attachment.url, caption } as any,
    },
  });

  const conversationState = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    select: { metadata: true },
  });
  const conversationMetadata = (conversationState?.metadata as Record<string, any> | null) || {};
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessage: '[Hình ảnh]',
      metadata: {
        ...conversationMetadata,
        pancakePageCustomerId: msg.from?.page_customer_id || conversationMetadata.pancakePageCustomerId || null,
        pancakeBotTurnStartedAt: conversationMetadata.pancakeBotTurnStartedAt || customerMessage.createdAt.toISOString(),
      },
    },
  });

  if (!shouldReply) return;

  if (conversation.status !== 'BOT') {
    console.log(
      `[Pancake] Conversation ${conversation.externalId || conversation.id} is ${conversation.status}` +
        ` (handoff=${conversation.handoffReason || 'none'}); saved customer image, skipped AI reply.`
    );
    return;
  }

  const productContext = env.PANCAKE_POS_API_KEY && env.PANCAKE_POS_SHOP_ID ? [] : await getProductContext(page);
  const payload = {
    conversationId: conversation.id,
    customer: {
      id: conversation.fakeUserId || msg.from?.id || 'anonymous',
      name: conversation.customerName || msg.from?.name || 'Khách hàng',
    },
    channel: page.channelName,
    message: {
      id: msg.id,
      text: caption,
      type: 'text' as const,
      timestamp: msg.inserted_at,
    },
    productContext,
    conversationHistory: history,
    businessRules: {
      allowCreateOrder: false,
      allowDiscountPromise: false,
      handoffWhenPhoneDetected: true,
      handoffWhenLowConfidence: true,
      minConfidence: env.AI_MIN_CONFIDENCE,
    },
  };

  const start = Date.now();
  const asyncAck = scheduleAsyncAck(page, conversation, pageAccessToken, msg.id, 'image');
  let result: Awaited<ReturnType<typeof aiGateway.chatImage>>;
  try {
    if (caption) {
      const captionResult = await aiGateway.chat(payload);
      const intent = String(captionResult.debug?.intent || captionResult.debug?.classifiedIntent || '');
      if (shouldRejectNonSalesIntent(intent, caption)) {
        result = {
          reply: 'Dạ em chỉ hỗ trợ tư vấn và mua các sản phẩm đang có trong kho shop ạ.',
          confidence: 1,
          handoff: false,
          handoffReason: null,
          tags: [],
          retrievedProducts: [],
          debug: { ...captionResult.debug, source: 'sales-scope-guard' },
        };
      } else {
        result = await aiGateway.chatImage(payload, image);
      }
    } else {
      result = await aiGateway.chatImage(payload, image);
    }
  } finally {
    asyncAck.cancel();
  }

  result.reply = pancakeCustomerAddressing(result.reply);
  await prisma.aiLog.create({
    data: {
      conversationId: conversation.id,
      userMessage: caption || '[image]',
      aiResponse: result.reply,
      confidence: result.confidence,
      handoff: result.handoff,
      handoffReason: result.handoffReason,
      retrievedProducts: result.retrievedProducts as any,
      rawRequest: { ...payload, asyncAckSent: asyncAck.wasSent() } as any,
      rawResponse: result as any,
      latencyMs: Date.now() - start,
      errorCode: result.handoffReason === 'AI_SERVER_ERROR' ? 'AI_SERVER_ERROR' : null,
    },
  });

  const hasProducts = result.retrievedProducts && result.retrievedProducts.length > 0;
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderType: 'AI',
      content: result.reply,
      messageType: hasProducts ? 'product_cards' : 'text',
      metadata: {
        ...(hasProducts ? { products: result.retrievedProducts } : {}),
        ...(result.debug?.reaskField ? { reaskField: result.debug.reaskField } : {}),
      } as any,
    },
  });

  if (REPLY_ENABLED) {
    try {
      await replyInbox(page.pageId, conversation.externalId || '', result.reply, pageAccessToken);
      console.log(`[Pancake] Replied to image from ${conversation.externalId} on page ${page.pageId}`);
    } catch (err: any) {
      console.error(`[Pancake] Failed to send image reply to ${conversation.externalId}:`, err.message);
    }
  }

  const isTransientError = result.handoff && result.handoffReason === 'AI_SERVER_ERROR';
  const finalStatus = result.handoff ? (isTransientError ? 'BOT' : 'HUMAN') : 'BOT';
  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: finalStatus,
      handoffReason: isTransientError ? null : (result.handoff ? result.handoffReason : null),
      lastMessage: result.reply,
    },
  });
  if (result.handoff && !isTransientError) {
    await setPancakeConversationNeedAssistance(updated, true, result.handoffReason);
  }
}

async function processConversation(page: PancakePageConfig, pancakeConv: PancakeConversation, bootstrapOnly = false) {
  const token = await getPageAccessToken(page);
  if (!token) return;

  const conversation = await upsertPancakeConversation(page, pancakeConv);
  if (!conversation.externalId) return;

  let messages: PancakeInboundMessage[] = [];
  try {
    messages = await fetchMessages(page.pageId, conversation.externalId, token);
  } catch (err: any) {
    console.error(`[Pancake] Failed to fetch messages for ${conversation.externalId} on page ${page.pageId}:`, err.message);
    return;
  }

  const meta = (conversation.metadata as Record<string, any>) || {};
  let lastProcessed = meta.lastProcessedInsertedAt || new Date(0).toISOString();
  let sorted: PancakeInboundMessage[];

  if (bootstrapOnly) {
    const allSorted = [...messages].sort((a, b) => compareInsertedAt(a.inserted_at, b.inserted_at));
    sorted = allSorted.filter((msg) => {
      const msgMs = insertedAtMs(msg.inserted_at);
      return msgMs != null && msgMs > SERVICE_STARTED_AT_MS;
    });

    if (sorted.length === 0) {
      const newest = newestInsertedAt(messages);
      if (newest) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: {
            metadata: {
              ...meta,
              pancakePageId: page.pageId,
              trackingStartedAt: meta.trackingStartedAt || new Date().toISOString(),
              lastProcessedInsertedAt: newest,
            },
          },
        });
      }
      return;
    }

    lastProcessed =
      newestInsertedAtAtOrBefore(allSorted, SERVICE_STARTED_AT_MS) ||
      meta.lastProcessedInsertedAt ||
      new Date(SERVICE_STARTED_AT_MS).toISOString();

    console.log(
      `[Pancake] Initial poll found ${sorted.length} new item(s) since startup in ${conversation.externalId}; processing.`
    );
  } else {
    if (!meta.lastProcessedInsertedAt) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          metadata: {
            ...meta,
            pancakePageId: page.pageId,
            trackingStartedAt: new Date().toISOString(),
            lastProcessedInsertedAt: new Date(0).toISOString(),
          },
        },
      });
    }

    // Only process messages inserted after our last cursor to avoid replying to stale history.
    sorted = [...messages]
      .filter((msg) => isInsertedAfter(msg.inserted_at, lastProcessed))
      .sort((a, b) => compareInsertedAt(a.inserted_at, b.inserted_at));
  }

  if (sorted.length > 0) {
    console.log(
      `[Pancake] ${conversation.externalId}: ${sorted.length} new item(s) after cursor; status=${conversation.status}.`
    );
  }

  let newestProcessed = lastProcessed;
  const messageOwner = { customerId: conversation.fakeUserId };
  const replyMessageId = latestPancakeCustomerMessageId(messageOwner, sorted);
  const history = pancakeConversationHistory(messageOwner, messages, replyMessageId || '');
  for (const msg of sorted) {
    const hasImage = (msg.attachments || []).some(isImageAttachment);
    try {
      if (!isCustomerMessage(messageOwner, msg)) {
        if (isInsertedAfter(msg.inserted_at, newestProcessed)) {
          newestProcessed = msg.inserted_at;
        }
        continue;
      }

      if (hasImage) {
        await handleImageMessage(page, conversation, msg, token, history, msg.id === replyMessageId);
      } else {
        await handleTextMessage(page, conversation, msg, token, history, msg.id === replyMessageId);
      }
      if (isInsertedAfter(msg.inserted_at, newestProcessed)) {
        newestProcessed = msg.inserted_at;
      }
    } catch (err: any) {
      console.error(`[Pancake] Error processing message ${msg.id}:`, err.message);
    }
  }

  if (newestProcessed !== lastProcessed) {
    const latestConversation = await prisma.conversation.findUnique({
      where: { id: conversation.id },
      select: { metadata: true },
    });
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        metadata: {
          ...meta,
          ...((latestConversation?.metadata as Record<string, any> | null) || {}),
          lastProcessedInsertedAt: newestProcessed,
        },
      },
    });
  }
}

async function processExpiredOrderDrafts(pages: PancakePageConfig[]): Promise<void> {
  let expired: Awaited<ReturnType<typeof findExpiredOrderDrafts>>;
  try {
    expired = await findExpiredOrderDrafts();
  } catch (err: any) {
    console.error('[Pancake] Failed to claim expired order drafts:', err.message);
    return;
  }

  for (const candidate of expired) {
    const conversation = await prisma.conversation.findUnique({ where: { id: candidate.conversationId } });
    if (!conversation?.externalId) continue;
    const metadata = (conversation.metadata as Record<string, any> | null) || {};
    const page = pages.find((candidate) => candidate.pageId === String(metadata.pancakePageId || ''));
    if (!page) {
      console.error(`[Pancake] Cannot auto-submit draft ${candidate.id}: page config not found.`);
      continue;
    }
    const token = await getPageAccessToken(page);
    if (!token) continue;
    const item = await confirmExpiredOrderDraft(candidate.id);
    if (!item) continue;

    let result = orderWorkflowToAutomationResult(item.result);
    try {
      result = await submitConfirmedPosOrder(page, conversation, result);
    } catch (err: any) {
      result = {
        ...result,
        reply: 'Dạ hệ thống chưa tạo được đơn tự động. Em chuyển nhân viên kiểm tra và lên đơn giúp mình ngay ạ.',
        handoff: true,
        handoffReason: 'ORDER_SUBMISSION_FAILED',
        tags: [...result.tags, 'need help'],
        debug: { ...result.debug, posOrderError: err.message },
      };
    }
    await persistPancakeAutomationResult(
      page,
      conversation,
      '[AUTO_CONFIRM_AFTER_30_MINUTES]',
      result,
      { source: 'order-auto-confirm', orderDraftId: item.result.debug.orderDraftId },
      token
    );
  }
}

async function pollOnce() {
  const pages = await getPageConfigs();
  if (pages.length === 0) {
    if (!warnedMissingPageConfig) {
      console.warn('[Pancake] No pages configured; add a page in Fakebook > Pancake Pages or set PANCAKE_PAGES_JSON/PANCAKE_PAGE_ID.');
      warnedMissingPageConfig = true;
    }
    return;
  }
  warnedMissingPageConfig = false;

  await processExpiredOrderDrafts(pages);

  for (const page of pages) {
    let token = await getPageAccessToken(page);
    if (!token) {
      console.warn(`[Pancake] Could not obtain page access token for page ${page.pageId}; skipping page.`);
      continue;
    }

    try {
      let conversations;
      try {
        conversations = await listConversations(page.pageId, token, { unread_first: true, order_by: 'updated_at' });
      } catch (err) {
        if (page.pageAccessToken || !page.accessToken) throw err;
        token = await getPageAccessToken(page, true);
        if (!token) throw err;
        conversations = await listConversations(page.pageId, token, { unread_first: true, order_by: 'updated_at' });
      }
      const initialPollCompleted = initialPollCompletedByPage.get(page.pageId) || false;
      const bootstrapOnly = !initialPollCompleted && !PROCESS_BACKLOG;
      if (!initialPollCompleted) {
        console.log(`[Pancake] Initial poll saw ${conversations.length} conversations ordered by updated_at on page ${page.pageId}.`);
      }
      // Limit per page per poll to avoid bursts; process the most recent ones.
      const toProcess = conversations.slice(0, 50);
      for (const pancakeConv of toProcess) {
        await processConversation(page, pancakeConv, bootstrapOnly);
      }
      if (!initialPollCompleted) {
        initialPollCompletedByPage.set(page.pageId, true);
        if (bootstrapOnly) {
          console.log(`[Pancake] Initial poll completed for page ${page.pageId}; existing messages were marked as seen.`);
        }
      }
    } catch (err: any) {
      console.error(`[Pancake] Poll error for page ${page.pageId}:`, err.message);
    }
  }
}

async function runPoll() {
  if (isRunning) return;
  isRunning = true;
  try {
    await pollOnce();
  } finally {
    isRunning = false;
  }
}

export function startPancakePolling() {
  if (!IS_ENABLED) {
    console.log('[Pancake] Polling is disabled. Set PANCAKE_POLLING_ENABLED=true to enable.');
    return;
  }
  if (timer) return;

  console.log(
    `[Pancake] Starting polling every ${POLL_INTERVAL_MS}ms` +
      ` (reply=${REPLY_ENABLED}, backlog=${PROCESS_BACKLOG}, asyncAck=${ASYNC_ACK_ENABLED ? `${ASYNC_ACK_DELAY_MS}ms` : 'false'})`
  );
  runPoll();
  timer = setInterval(runPoll, POLL_INTERVAL_MS);
}

export function stopPancakePolling() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export { sendMessage, replyInbox };
