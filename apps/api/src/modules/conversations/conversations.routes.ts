import { Router } from 'express';
import prisma from '../../lib/prisma';
import { aiGateway } from '../ai-gateway';
import { env } from '../../config/env';
import { ok, fail } from '../../lib/response';

export const conversationsRouter = Router();
export const chatRouter = Router();

// POST /api/conversations - Create a conversation
conversationsRouter.post('/', async (req, res) => {
  try {
    const { customerName } = req.body;
    if (!customerName) {
      return fail(res, 'MISSING_CUSTOMER_NAME', 'Vui lòng cung cấp tên khách hàng.');
    }

    const fakeUserId = '1000' + Math.floor(100000 + Math.random() * 900000); // 10-digit fake FB ID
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
conversationsRouter.get('/', async (req, res) => {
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

    const conversation = await prisma.conversation.findUnique({
      where: { id },
    });

    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        status: 'HUMAN',
        handoffReason: reason || 'MANUAL',
      },
    });

    // Save SYSTEM message
    await prisma.message.create({
      data: {
        conversationId: id,
        senderType: 'SYSTEM',
        content: `Cuộc trò chuyện đã được chuyển sang nhân viên hỗ trợ (Lý do: ${reason || 'Yêu cầu thủ công'}).`,
        messageType: 'text',
      },
    });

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

    const conversation = await prisma.conversation.findUnique({
      where: { id },
    });

    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        status: 'BOT',
        handoffReason: null,
      },
    });

    // Save SYSTEM message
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

// POST /api/chat/send - Orchestration endpoint for sending messages
chatRouter.post('/send', async (req, res) => {
  try {
    const { conversationId, message } = req.body;

    if (!conversationId || !message) {
      return fail(res, 'MISSING_PARAMS', 'Vui lòng cung cấp ID cuộc hội thoại và nội dung tin nhắn.');
    }

    // 1. Get conversation
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return fail(res, 'CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.', 404);
    }

    // 2. Save CUSTOMER message
    const customerMsg = await prisma.message.create({
      data: {
        conversationId,
        senderType: 'CUSTOMER',
        content: message.trim(),
        messageType: 'text',
      },
    });

    // 3. Check status — bot im lặng khi HUMAN (người thật tiếp quản) HOẶC PAUSED
    // (lỗi AI server → cần Resume AI thủ công). Nhất quán với Composer đang khoá cả 2.
    if (conversation.status !== 'BOT') {
      // Bot is silent, just update last message
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessage: message.trim() },
      });
      return ok(res, {
        customerMessage: customerMsg,
        aiMessage: null,
        products: [],
        ai: {
          confidence: 1,
          handoff: true,
          handoffReason: conversation.handoffReason,
          latencyMs: 0,
        },
      });
    }

    // 4. Retrieve conversation history for AI payload
    const recentMessages = await prisma.message.findMany({
      where: {
        conversationId,
        senderType: { in: ['CUSTOMER', 'AI'] },
      },
      orderBy: { createdAt: 'desc' },
      take: env.AI_HISTORY_LIMIT,
    });

    // Reverse to chronological order
    const historyPayload = recentMessages
      .reverse()
      .map((msg) => ({
        role: msg.senderType === 'CUSTOMER' ? ('customer' as const) : ('assistant' as const),
        content: msg.content,
      }));

    // 5. Call AI Gateway
    const aiRequestPayload = {
      conversationId,
      customer: {
        id: conversation.fakeUserId || 'anonymous',
        name: conversation.customerName || 'Khách hàng',
      },
      channel: 'fake_facebook' as const,
      message: {
        id: customerMsg.id,
        text: message.trim(),
        type: 'text' as const,
        timestamp: customerMsg.createdAt.toISOString(),
      },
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
    const result = await aiGateway.chat(aiRequestPayload);
    const latencyMs = Date.now() - start;

    // 6. Save AiLog
    const errorCode = result.handoffReason === 'AI_SERVER_ERROR' ? 'AI_SERVER_ERROR' : null;
    await prisma.aiLog.create({
      data: {
        conversationId,
        userMessage: message.trim(),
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

    // 7. Save AI message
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

    // 8. Handle Handoff execution
    let finalStatus = conversation.status;
    let finalHandoffReason = conversation.handoffReason;

    if (result.handoff) {
      finalStatus = result.handoffReason === 'AI_SERVER_ERROR' ? 'PAUSED' : 'HUMAN';
      finalHandoffReason = result.handoffReason;

      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          status: finalStatus,
          handoffReason: finalHandoffReason,
          lastMessage: result.reply,
        },
      });

      // Save SYSTEM notification message
      let systemContent = '';
      switch (result.handoffReason) {
        case 'CUSTOMER_PHONE':
          systemContent = 'Cuộc trò chuyện được chuyển cho sales chăm sóc (Lý do: Phát hiện SĐT khách hàng).';
          break;
        case 'ORDER_INTENT':
          systemContent = 'Cuộc trò chuyện được chuyển cho sales chốt đơn (Lý do: Khách có nhu cầu đặt hàng).';
          break;
        case 'COMPLAINT':
          systemContent = 'Cuộc trò chuyện chuyển cho sales xử lý (Lý do: Phát hiện khiếu nại).';
          break;
        case 'LOW_CONFIDENCE':
          systemContent = 'Cuộc trò chuyện chuyển cho sales (Lý do: Độ tự tin của trợ lý AI thấp).';
          break;
        case 'ASK_HUMAN':
          systemContent = 'Cuộc trò chuyện đã chuyển cho sales (Lý do: Khách yêu cầu gặp nhân viên).';
          break;
        case 'PRICE_NEGOTIATION':
          systemContent = 'Cuộc trò chuyện chuyển cho sales (Lý do: Khách hàng thương lượng giá cả).';
          break;
        case 'AI_SERVER_ERROR':
          systemContent = 'AI hiện chưa phản hồi được. Cuộc trò chuyện đã được chuyển sang trạng thái cần hỗ trợ.';
          break;
        default:
          systemContent = 'Hệ thống đã chuyển hội thoại sang cho nhân viên hỗ trợ.';
          break;
      }

      await prisma.message.create({
        data: {
          conversationId,
          senderType: 'SYSTEM',
          content: systemContent,
          messageType: 'text',
        },
      });
    } else {
      // Normal bot response, update conversation last message and timestamps
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessage: result.reply,
        },
      });
    }

    return ok(res, {
      customerMessage: customerMsg,
      aiMessage: aiMsg,
      products: result.retrievedProducts,
      ai: {
        confidence: result.confidence,
        handoff: result.handoff,
        handoffReason: finalHandoffReason,
        latencyMs,
      },
    });
  } catch (error: any) {
    console.error('❌ Lỗi khi gửi tin nhắn:', error);
    return fail(res, 'SEND_MESSAGE_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});
