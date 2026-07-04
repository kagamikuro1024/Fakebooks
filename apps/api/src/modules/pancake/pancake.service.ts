import axios from 'axios';
import prisma from '../../lib/prisma';
import { env } from '../../config/env';
import { aiGateway } from '../ai-gateway';
import {
  fetchMessages,
  generatePageAccessToken,
  listConversations,
  replyInbox,
  sendMessage,
  PancakeInboundMessage,
  PancakeConversation,
} from './pancake.client';

const PAGE_ID = env.PANCAKE_PAGE_ID;
const POLL_INTERVAL_MS = Math.max(3000, env.PANCAKE_POLL_INTERVAL_MS);
const IS_ENABLED = env.PANCAKE_POLLING_ENABLED === 'true';
const REPLY_ENABLED = env.PANCAKE_REPLY_ENABLED === 'true';
const CHANNEL = env.PANCAKE_CHANNEL_NAME;

let timer: NodeJS.Timeout | null = null;
let isRunning = false;
let cachedPageAccessToken: string | null = null;

async function getPageAccessToken(): Promise<string | null> {
  if (cachedPageAccessToken) return cachedPageAccessToken;
  if (!PAGE_ID) return null;

  const userAccessToken = env.PANCAKE_ACCESS_TOKEN;
  if (!userAccessToken) {
    console.warn('[Pancake] PANCAKE_ACCESS_TOKEN is not set; cannot generate page access token.');
    return null;
  }

  try {
    cachedPageAccessToken = await generatePageAccessToken(PAGE_ID, userAccessToken);
    console.log('[Pancake] Generated page access token successfully.');
    return cachedPageAccessToken;
  } catch (err: any) {
    console.error('[Pancake] Failed to generate page access token:', err.message);
    return null;
  }
}

export function invalidatePageAccessToken() {
  cachedPageAccessToken = null;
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

function isCustomerMessage(msg: PancakeInboundMessage): boolean {
  // Skip messages sent by page staff / automated systems / our own replies.
  const from = msg.from || {};
  if (from.admin_id || from.uid) return false;
  if (from.ai_generated || from.is_automated) return false;
  // Customer messages come from the conversation owner and lack admin ids.
  return true;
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

async function upsertPancakeConversation(pancakeConv: PancakeConversation) {
  const externalId = pancakeConv.id;
  const customer = pancakeConv.from || { id: '', name: 'Khách hàng' };

  const existing = await prisma.conversation.findFirst({
    where: { externalId },
  });

  if (existing) {
    return prisma.conversation.update({
      where: { id: existing.id },
      data: {
        fakeUserId: customer.id || existing.fakeUserId,
        customerName: customer.name || existing.customerName,
        metadata: {
          ...(existing.metadata as Record<string, any>),
          pancakePageId: PAGE_ID,
        },
      },
    });
  }

  const nowIso = new Date().toISOString();
  return prisma.conversation.create({
    data: {
      externalId,
      fakeUserId: customer.id,
      customerName: customer.name || 'Khách hàng',
      status: 'BOT',
      lastMessage: pancakeConv.snippet || 'Cuộc hội thoại từ Pancake',
      metadata: {
        pancakePageId: PAGE_ID,
        trackingStartedAt: nowIso,
        lastProcessedInsertedAt: nowIso,
      },
    },
  });
}

async function buildHistory(conversationId: string) {
  const messages = await prisma.message.findMany({
    where: { conversationId, senderType: { in: ['CUSTOMER', 'AI'] } },
    orderBy: { createdAt: 'desc' },
    take: env.AI_HISTORY_LIMIT,
  });
  return messages.reverse().map((msg) => ({
    role: msg.senderType === 'CUSTOMER' ? ('customer' as const) : ('assistant' as const),
    content: msg.content,
  }));
}

async function handleTextMessage(
  conversation: { id: string; externalId: string | null; status: string; fakeUserId: string | null; customerName: string | null },
  msg: PancakeInboundMessage,
  pageAccessToken: string
) {
  const text = stripHtml(msg.original_message || msg.message || '');
  if (!text) return;

  const alreadyExists = await prisma.message.findFirst({
    where: { conversationId: conversation.id, externalId: msg.id },
  });
  if (alreadyExists) return;

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      externalId: msg.id,
      senderType: 'CUSTOMER',
      content: text,
      messageType: 'text',
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessage: text },
  });

  if (conversation.status !== 'BOT') {
    console.log(`[Pancake] Conversation ${conversation.id} is ${conversation.status}; skipping AI reply.`);
    return;
  }

  const history = await buildHistory(conversation.id);
  const payload = {
    conversationId: conversation.id,
    customer: {
      id: conversation.fakeUserId || msg.from?.id || 'anonymous',
      name: conversation.customerName || msg.from?.name || 'Khách hàng',
    },
    channel: CHANNEL,
    message: {
      id: msg.id,
      text,
      type: 'text' as const,
      timestamp: msg.inserted_at,
    },
    conversationHistory: history,
    businessRules: {
      allowCreateOrder: false,
      allowDiscountPromise: false,
      handoffWhenPhoneDetected: true,
      handoffWhenLowConfidence: true,
      minConfidence: env.AI_MIN_CONFIDENCE,
    },
  };

  const result = await aiGateway.chat(payload);

  await prisma.aiLog.create({
    data: {
      conversationId: conversation.id,
      userMessage: text,
      aiResponse: result.reply,
      confidence: result.confidence,
      handoff: result.handoff,
      handoffReason: result.handoffReason,
      retrievedProducts: result.retrievedProducts as any,
      rawRequest: payload as any,
      rawResponse: result as any,
      latencyMs: 0,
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
      metadata: (hasProducts ? { products: result.retrievedProducts } : null) as any,
    },
  });

  if (REPLY_ENABLED) {
    try {
      await replyInbox(PAGE_ID, conversation.externalId || '', result.reply, pageAccessToken);
      console.log(`[Pancake] Replied to ${conversation.externalId}`);
    } catch (err: any) {
      console.error(`[Pancake] Failed to send reply to ${conversation.externalId}:`, err.message);
    }
  }

  const finalStatus = result.handoff ? (result.handoffReason === 'AI_SERVER_ERROR' ? 'PAUSED' : 'HUMAN') : 'BOT';
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: finalStatus,
      handoffReason: result.handoff ? result.handoffReason : null,
      lastMessage: result.reply,
    },
  });
}

async function handleImageMessage(
  conversation: { id: string; status: string; externalId: string | null; fakeUserId: string | null; customerName: string | null },
  msg: PancakeInboundMessage,
  pageAccessToken: string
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

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      externalId: msg.id,
      senderType: 'CUSTOMER',
      content: caption || '[Đã gửi một hình ảnh]',
      messageType: 'image',
      metadata: { imageUrl: attachment.url, caption } as any,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessage: '[Hình ảnh]' },
  });

  if (conversation.status !== 'BOT') {
    console.log(`[Pancake] Conversation ${conversation.id} is ${conversation.status}; skipping AI image reply.`);
    return;
  }

  const history = await buildHistory(conversation.id);
  const payload = {
    conversationId: conversation.id,
    customer: {
      id: conversation.fakeUserId || msg.from?.id || 'anonymous',
      name: conversation.customerName || msg.from?.name || 'Khách hàng',
    },
    channel: CHANNEL,
    message: {
      id: msg.id,
      text: caption,
      type: 'text' as const,
      timestamp: msg.inserted_at,
    },
    conversationHistory: history,
    businessRules: {
      allowCreateOrder: false,
      allowDiscountPromise: false,
      handoffWhenPhoneDetected: true,
      handoffWhenLowConfidence: true,
      minConfidence: env.AI_MIN_CONFIDENCE,
    },
  };

  const result = await aiGateway.chatImage(payload, image);

  await prisma.aiLog.create({
    data: {
      conversationId: conversation.id,
      userMessage: caption || '[image]',
      aiResponse: result.reply,
      confidence: result.confidence,
      handoff: result.handoff,
      handoffReason: result.handoffReason,
      retrievedProducts: result.retrievedProducts as any,
      rawRequest: payload as any,
      rawResponse: result as any,
      latencyMs: 0,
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
      metadata: (hasProducts ? { products: result.retrievedProducts } : null) as any,
    },
  });

  if (REPLY_ENABLED) {
    try {
      await replyInbox(PAGE_ID, conversation.externalId || '', result.reply, pageAccessToken);
      console.log(`[Pancake] Replied to image from ${conversation.externalId}`);
    } catch (err: any) {
      console.error(`[Pancake] Failed to send image reply to ${conversation.externalId}:`, err.message);
    }
  }

  const finalStatus = result.handoff ? (result.handoffReason === 'AI_SERVER_ERROR' ? 'PAUSED' : 'HUMAN') : 'BOT';
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: finalStatus,
      handoffReason: result.handoff ? result.handoffReason : null,
      lastMessage: result.reply,
    },
  });
}

async function processConversation(pancakeConv: PancakeConversation) {
  if (!PAGE_ID) return;
  const token = await getPageAccessToken();
  if (!token) return;

  const conversation = await upsertPancakeConversation(pancakeConv);
  if (!conversation.externalId) return;

  let messages: PancakeInboundMessage[] = [];
  try {
    messages = await fetchMessages(PAGE_ID, conversation.externalId, token);
  } catch (err: any) {
    console.error(`[Pancake] Failed to fetch messages for ${conversation.externalId}:`, err.message);
    return;
  }

  const meta = (conversation.metadata as Record<string, any>) || {};
  const lastProcessed = meta.lastProcessedInsertedAt || meta.trackingStartedAt || new Date(0).toISOString();

  // Messages are returned newest-first; process oldest-first so history stays coherent.
  // Only process messages inserted after our last cursor to avoid replying to stale history.
  const sorted = [...messages]
    .filter((msg) => (msg.inserted_at || '') > lastProcessed)
    .reverse();

  let newestProcessed = lastProcessed;
  for (const msg of sorted) {
    if (!isCustomerMessage(msg)) continue;

    const hasImage = (msg.attachments || []).some(isImageAttachment);
    try {
      if (hasImage) {
        await handleImageMessage(conversation, msg, token);
      } else {
        await handleTextMessage(conversation, msg, token);
      }
      if ((msg.inserted_at || '') > newestProcessed) {
        newestProcessed = msg.inserted_at;
      }
    } catch (err: any) {
      console.error(`[Pancake] Error processing message ${msg.id}:`, err.message);
    }
  }

  if (newestProcessed !== lastProcessed) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        metadata: {
          ...meta,
          lastProcessedInsertedAt: newestProcessed,
        },
      },
    });
  }
}

async function pollOnce() {
  if (!PAGE_ID) {
    console.warn('[Pancake] PANCAKE_PAGE_ID is not set; skipping poll.');
    return;
  }

  const token = await getPageAccessToken();
  if (!token) {
    console.warn('[Pancake] Could not obtain page access token; skipping poll.');
    return;
  }

  try {
    const conversations = await listConversations(PAGE_ID, token, { unread_first: true });
    // Limit per poll to avoid bursts; process the most recent ones.
    const toProcess = conversations.slice(0, 20);
    for (const pancakeConv of toProcess) {
      await processConversation(pancakeConv);
    }
  } catch (err: any) {
    console.error('[Pancake] Poll error:', err.message);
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
  if (!PAGE_ID) {
    console.warn('[Pancake] PANCAKE_PAGE_ID missing; polling will not start.');
    return;
  }
  if (timer) return;

  console.log(`[Pancake] Starting polling every ${POLL_INTERVAL_MS}ms for page ${PAGE_ID}`);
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
