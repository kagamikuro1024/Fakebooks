import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import prisma from '../../lib/prisma';
import { aiGateway } from '../ai-gateway';
import { ChatResponseData } from '../ai-gateway/types';
import { env } from '../../config/env';
import { ok, fail } from '../../lib/response';
import { getActiveOrderWorkflowState, maybeHandleOrderWorkflow, OrderWorkflowResult } from '../orders/order-workflow.service';
import { setPancakeConversationNeedAssistance, submitConfirmedPosOrder } from '../pancake/pancake.service';

export const conversationsRouter = Router();
export const chatRouter = Router();

// Map handoff reason -> câu thông báo SYSTEM (dùng chung cho /send và /send-image).
function handoffSystemMessage(reason: string | null): string {
  switch (reason) {
    case 'CUSTOMER_PHONE':
      return 'Cuộc trò chuyện được chuyển cho sales chăm sóc (Lý do: Phát hiện SĐT khách hàng).';
    case 'ORDER_INTENT':
      return 'Cuộc trò chuyện được chuyển cho sales chốt đơn (Lý do: Khách có nhu cầu đặt hàng).';
    case 'COMPLAINT':
      return 'Cuộc trò chuyện chuyển cho sales xử lý (Lý do: Phát hiện khiếu nại).';
    case 'LOW_CONFIDENCE':
      return 'Cuộc trò chuyện chuyển cho sales (Lý do: Độ tự tin của trợ lý AI thấp).';
    case 'ASK_HUMAN':
      return 'Cuộc trò chuyện đã chuyển cho sales (Lý do: Khách yêu cầu gặp nhân viên).';
    case 'PRICE_NEGOTIATION':
      return 'Cuộc trò chuyện chuyển cho sales (Lý do: Khách hàng thương lượng giá cả).';
    case 'OUT_OF_KB':
      return 'Cuộc trò chuyện chuyển cho sales kiểm tra thêm (Lý do: Ngoài dữ liệu hiện có).';
    case 'AI_SERVER_ERROR':
      return 'AI hiện chưa phản hồi được. Cuộc trò chuyện đã được chuyển sang trạng thái cần hỗ trợ.';
    default:
      return 'Hệ thống đã chuyển hội thoại sang cho nhân viên hỗ trợ.';
  }
}

function orderWorkflowToChatResponse(result: OrderWorkflowResult): ChatResponseData {
  return {
    reply: result.reply,
    confidence: result.confidence,
    handoff: result.handoff,
    handoffReason: result.handoffReason as any,
    tags: result.tags,
    retrievedProducts: result.products,
    debug: result.debug,
  };
}

async function persistAssistantResult(
  conversation: {
    id: string;
    handoffReason: string | null;
    externalId?: string | null;
    metadata?: any;
  },
  userMessage: string,
  result: ChatResponseData,
  rawRequest: any,
  latencyMs: number
) {
  const errorCode = result.handoffReason === 'AI_SERVER_ERROR' ? 'AI_SERVER_ERROR' : null;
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
      errorCode,
    },
  });

  const hasProducts = result.retrievedProducts && result.retrievedProducts.length > 0;
  const aiMsg = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderType: 'AI',
      content: result.reply,
      messageType: hasProducts ? 'product_cards' : 'text',
      metadata: (hasProducts ? { products: result.retrievedProducts } : null) as any,
    },
  });

  let finalHandoffReason = conversation.handoffReason;
  if (result.handoff) {
    const isTransientError = result.handoffReason === 'AI_SERVER_ERROR';
    const finalStatus = isTransientError ? 'BOT' : 'HUMAN';
    finalHandoffReason = isTransientError ? conversation.handoffReason : result.handoffReason;
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { status: finalStatus, handoffReason: finalHandoffReason, lastMessage: result.reply },
    });
    if (!isTransientError) {
      const updated = await prisma.conversation.findUnique({ where: { id: conversation.id } });
      if (updated) {
        await prisma.message.create({
          data: { conversationId: conversation.id, senderType: 'SYSTEM', content: handoffSystemMessage(result.handoffReason), messageType: 'text' },
        });
        await setPancakeConversationNeedAssistance(updated, true, result.handoffReason);
      }
    }
  } else {
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessage: result.reply } });
  }

  return {
    aiMessage: aiMsg,
    products: result.retrievedProducts,
    ai: { confidence: result.confidence, handoff: result.handoff, handoffReason: finalHandoffReason, latencyMs },
    order: result.debug?.orderDraftId ? { id: result.debug.orderDraftId, workflow: result.debug.orderWorkflow } : null,
  };
}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) {
      return cb(new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF.'));
    }
    cb(null, true);
  },
});

// POST /api/conversations - Create a conversation
conversationsRouter.post('/', async (req, res) => {
  try {
    const { customerName } = req.body;
    if (!customerName) {
      return fail(res, 'MISSING_CUSTOMER_NAME', 'Vui lòng cung cấp tên khách hàng.');
    }

    const fakeUserId = '1000' + Math.floor(100000 + Math.random() * 900000);
    const conversation = await prisma.conversation.create({
      data: {
        customerName,
        fakeUserId,
        status: 'BOT',
        lastMessage: 'Cuộc hội thoại mới được khởi tạo',
      },
    });

    return ok(res, conversation);
  } catch (error: any) {
    console.error('❌ Lỗi khi tạo cuộc hội thoại:', error);
    return fail(res, 'CREATE_CONVERSATION_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// GET /api/conversations - List all conversations
conversationsRouter.get('/', async (_req, res) => {
  try {
    const conversations = await prisma.conversation.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return ok(res, conversations);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy danh sách cuộc hội thoại:', error);
    return fail(res, 'GET_CONVERSATIONS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// GET /api/conversations/:id/messages - Get messages history
conversationsRouter.get('/:id/messages', async (req, res) => {
  try {
    const { id } = req.params;
    const messages = await prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
    });
    return ok(res, messages);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy lịch sử tin nhắn:', error);
    return fail(res, 'GET_MESSAGES_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// GET /api/conversations/:id/last-log - Get last AI diagnostic log
conversationsRouter.get('/:id/last-log', async (req, res) => {
  try {
    const { id } = req.params;
    const lastLog = await prisma.aiLog.findFirst({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
    });
    return ok(res, lastLog);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy log AI cuối cùng:', error);
    return fail(res, 'GET_LAST_LOG_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// POST /api/conversations/:id/handoff - Manual Handoff to human
conversationsRouter.post('/:id/handoff', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const conversation = await prisma.conversation.findUnique({ where: { id } });
    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { status: 'HUMAN', handoffReason: reason || 'MANUAL' },
    });

    await prisma.message.create({
      data: {
        conversationId: id,
        senderType: 'SYSTEM',
        content: `Cuộc trò chuyện đã được chuyển sang nhân viên hỗ trợ (Lý do: ${reason || 'Yêu cầu thủ công'}).`,
        messageType: 'text',
      },
    });

    if (!(await setPancakeConversationNeedAssistance(updated, true, reason || 'MANUAL'))) {
      return fail(res, 'PANCAKE_TAG_UPDATE_FAILED', 'Không thể bật tag need assistance trên Pancake.', 502);
    }

    return ok(res, updated);
  } catch (error: any) {
    console.error('❌ Lỗi khi chuyển giao thủ công:', error);
    return fail(res, 'HANDOFF_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// POST /api/conversations/:id/resume-ai - Resume AI bot
conversationsRouter.post('/:id/resume-ai', async (req, res) => {
  try {
    const { id } = req.params;

    const conversation = await prisma.conversation.findUnique({ where: { id } });
    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    if (!(await setPancakeConversationNeedAssistance(conversation, false))) {
      return fail(res, 'PANCAKE_TAG_UPDATE_FAILED', 'Không thể tắt tag need assistance trên Pancake.', 502);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        status: 'BOT',
        handoffReason: null,
        metadata: {
          ...((conversation.metadata as Record<string, any> | null) || {}),
          pancakeBotTurnStartedAt: new Date().toISOString(),
        },
      },
    });

    await prisma.message.create({
      data: {
        conversationId: id,
        senderType: 'SYSTEM',
        content: 'Trợ lý AI đã được kích hoạt trở lại.',
        messageType: 'text',
      },
    });

    return ok(res, updated);
  } catch (error: any) {
    console.error('❌ Lỗi khi kích hoạt lại bot:', error);
    return fail(res, 'RESUME_AI_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// POST /api/chat/send - Orchestration cho tin nhắn text
chatRouter.post('/send', async (req, res) => {
  try {
    const { conversationId, message } = req.body;
    if (!conversationId || !message) {
      return fail(res, 'MISSING_PARAMS', 'Vui lòng cung cấp ID cuộc hội thoại và nội dung tin nhắn.');
    }

    const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    const customerMsg = await prisma.message.create({
      data: { conversationId, senderType: 'CUSTOMER', content: message.trim(), messageType: 'text' },
    });

    // Bot im khi HUMAN/PAUSED (cần Resume AI thủ công).
    if (conversation.status !== 'BOT') {
      await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessage: message.trim() } });
      return ok(res, {
        customerMessage: customerMsg,
        aiMessage: null,
        products: [],
        ai: { confidence: 1, handoff: true, handoffReason: conversation.handoffReason, latencyMs: 0 },
      });
    }

    const recentMessages = await prisma.message.findMany({
      where: { conversationId, senderType: { in: ['CUSTOMER', 'AI'] } },
      orderBy: { createdAt: 'desc' },
      take: env.AI_HISTORY_LIMIT,
    });
    const historyPayload = recentMessages.reverse().map((msg) => ({
      role: msg.senderType === 'CUSTOMER' ? ('customer' as const) : ('assistant' as const),
      content: msg.content,
    }));
    const orderWorkflowState = await getActiveOrderWorkflowState(conversationId);

    const aiRequestPayload = {
      conversationId,
      customer: { id: conversation.fakeUserId || 'anonymous', name: conversation.customerName || 'Khách hàng' },
      channel: env.PANCAKE_CHANNEL_NAME,
      message: { id: customerMsg.id, text: message.trim(), type: 'text' as const, timestamp: customerMsg.createdAt.toISOString() },
      conversationHistory: historyPayload,
      businessRules: {
        allowCreateOrder: env.ORDER_FLOW_ENABLED === 'true',
        allowDiscountPromise: false,
        handoffWhenPhoneDetected: true,
        handoffWhenLowConfidence: true,
        minConfidence: env.AI_MIN_CONFIDENCE,
        activeOrderWorkflow: orderWorkflowState.active,
        activeOrderStatus: orderWorkflowState.status,
      },
    };

    const start = Date.now();
    const aiResult = await aiGateway.chat(aiRequestPayload);
    const orderResult = await maybeHandleOrderWorkflow({
      conversation,
      text: message.trim(),
      allowStart: true,
      aiResult,
    });
    let result = orderResult ? orderWorkflowToChatResponse(orderResult) : aiResult;
    if (orderResult?.debug?.orderWorkflow === 'confirmed') {
      try {
        result = await submitConfirmedPosOrder(
          {
            pageId: String((conversation.metadata as any)?.pancakePageId || env.PANCAKE_PAGE_ID || ''),
            warehouseId: String((conversation.metadata as any)?.pancakeWarehouseId || ''),
          },
          conversation,
          result,
        ) as ChatResponseData;
      } catch (error: any) {
        result = {
          ...result,
          reply: 'Dạ đơn đã đủ thông tin nhưng hệ thống POS chưa nhận được đơn. Em chuyển nhân viên kiểm tra và lên đơn giúp mình ngay ạ.',
          handoff: true,
          handoffReason: 'POS_ORDER_ERROR' as any,
          tags: [...result.tags, 'Lỗi tạo đơn POS'],
          debug: { ...result.debug, posOrderError: error.message },
        };
      }
    }
    const latencyMs = Date.now() - start;

    const persisted = await persistAssistantResult(
      conversation,
      message.trim(),
      result,
      orderResult ? { aiPayload: aiRequestPayload, aiResult, source: 'order-workflow', phase: 'ai_order_intent' } : aiRequestPayload,
      latencyMs
    );

    return ok(res, { customerMessage: customerMsg, ...persisted });
  } catch (error: any) {
    console.error('❌ Lỗi khi gửi tin nhắn:', error);
    return fail(res, 'SEND_MESSAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// POST /api/chat/send-image - khách gửi ảnh → backend proxy sang AI /v1/chat/image
chatRouter.post('/send-image', imageUpload.single('image'), async (req, res) => {
  try {
    const { conversationId, message } = req.body;
    if (!conversationId) {
      return fail(res, 'MISSING_PARAMS', 'Vui lòng cung cấp ID cuộc hội thoại.');
    }
    if (!req.file) {
      return fail(res, 'MISSING_IMAGE', 'Vui lòng đính kèm ảnh.');
    }

    const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    // Lưu ảnh khách để hiển thị lại trong chat (phục vụ tại /static/uploads).
    const rawExt = (req.file.originalname.split('.').pop() || 'jpg').toLowerCase();
    const ext = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(rawExt) ? rawExt : 'jpg';
    const filename = `${Date.now()}-${Math.floor(Math.random() * 1e6)}.${ext}`;
    const uploadsDir = path.join(__dirname, '../../../storage/uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, filename), req.file.buffer);
    const imageUrl = `/static/uploads/${filename}`;
    const caption = (message || '').trim();

    const customerMsg = await prisma.message.create({
      data: {
        conversationId,
        senderType: 'CUSTOMER',
        content: caption || '[Đã gửi một hình ảnh]',
        messageType: 'image',
        metadata: { imageUrl, caption } as any,
      },
    });

    if (conversation.status !== 'BOT') {
      await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessage: '[Hình ảnh]' } });
      return ok(res, {
        customerMessage: customerMsg,
        aiMessage: null,
        products: [],
        ai: { confidence: 1, handoff: true, handoffReason: conversation.handoffReason, latencyMs: 0 },
      });
    }

    const recentMessages = await prisma.message.findMany({
      where: { conversationId, senderType: { in: ['CUSTOMER', 'AI'] } },
      orderBy: { createdAt: 'desc' },
      take: env.AI_HISTORY_LIMIT,
    });
    const historyPayload = recentMessages.reverse().map((msg) => ({
      role: msg.senderType === 'CUSTOMER' ? ('customer' as const) : ('assistant' as const),
      content: msg.content,
    }));

    const aiRequestPayload = {
      conversationId,
      customer: { id: conversation.fakeUserId || 'anonymous', name: conversation.customerName || 'Khách hàng' },
      channel: env.PANCAKE_CHANNEL_NAME,
      message: { id: customerMsg.id, text: caption, type: 'text' as const, timestamp: customerMsg.createdAt.toISOString() },
      conversationHistory: historyPayload,
      businessRules: {
        allowCreateOrder: false,
        allowDiscountPromise: false,
        handoffWhenPhoneDetected: true,
        handoffWhenLowConfidence: true,
        minConfidence: env.AI_MIN_CONFIDENCE,
      },
    };

    const start = Date.now();
    const result = await aiGateway.chatImage(aiRequestPayload, {
      buffer: req.file.buffer,
      filename: req.file.originalname || filename,
      mimetype: req.file.mimetype,
    });
    const latencyMs = Date.now() - start;

    const errorCode = result.handoffReason === 'AI_SERVER_ERROR' ? 'AI_SERVER_ERROR' : null;
    await prisma.aiLog.create({
      data: {
        conversationId,
        userMessage: caption || '[image]',
        aiResponse: result.reply,
        confidence: result.confidence,
        handoff: result.handoff,
        handoffReason: result.handoffReason,
        retrievedProducts: result.retrievedProducts as any,
        rawRequest: aiRequestPayload as any,
        rawResponse: result as any,
        latencyMs,
        errorCode,
      },
    });

    const hasProducts = result.retrievedProducts && result.retrievedProducts.length > 0;
    const aiMsg = await prisma.message.create({
      data: {
        conversationId,
        senderType: 'AI',
        content: result.reply,
        messageType: hasProducts ? 'product_cards' : 'text',
        metadata: (hasProducts ? { products: result.retrievedProducts } : null) as any,
      },
    });

    let finalHandoffReason = conversation.handoffReason;
    if (result.handoff) {
      const isTransientError = result.handoffReason === 'AI_SERVER_ERROR';
      const finalStatus = isTransientError ? 'BOT' : 'HUMAN';
      finalHandoffReason = isTransientError ? conversation.handoffReason : result.handoffReason;
      const updated = await prisma.conversation.update({
        where: { id: conversationId },
        data: { status: finalStatus, handoffReason: finalHandoffReason, lastMessage: result.reply },
      });
      if (!isTransientError) {
        await prisma.message.create({
          data: { conversationId, senderType: 'SYSTEM', content: handoffSystemMessage(result.handoffReason), messageType: 'text' },
        });
        await setPancakeConversationNeedAssistance(updated, true, result.handoffReason);
      }
    } else {
      await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessage: result.reply } });
    }

    return ok(res, {
      customerMessage: customerMsg,
      aiMessage: aiMsg,
      products: result.retrievedProducts,
      ai: { confidence: result.confidence, handoff: result.handoff, handoffReason: finalHandoffReason, latencyMs },
    });
  } catch (error: any) {
    console.error('❌ Lỗi khi gửi ảnh:', error);
    return fail(res, 'SEND_IMAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});
