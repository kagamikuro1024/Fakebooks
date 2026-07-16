import { Router } from 'express';
import prisma from '../../lib/prisma';
import { ok, fail } from '../../lib/response';

export const ordersRouter = Router();

ordersRouter.get('/', async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const orders = status
      ? await prisma.$queryRaw`
          SELECT od.*, json_build_object(
            'id', c.id,
            'externalId', c.external_id,
            'customerName', c.customer_name,
            'status', c.status,
            'handoffReason', c.handoff_reason
          ) AS conversation
          FROM order_drafts od
          JOIN conversations c ON c.id = od.conversation_id
          WHERE od.status = ${status}
          ORDER BY od.updated_at DESC
          LIMIT 100
        `
      : await prisma.$queryRaw`
          SELECT od.*, json_build_object(
            'id', c.id,
            'externalId', c.external_id,
            'customerName', c.customer_name,
            'status', c.status,
            'handoffReason', c.handoff_reason
          ) AS conversation
          FROM order_drafts od
          JOIN conversations c ON c.id = od.conversation_id
          ORDER BY od.updated_at DESC
          LIMIT 100
        `;
    return ok(res, orders);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy danh sách đơn:', error);
    return fail(res, 'GET_ORDERS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

ordersRouter.get('/conversation/:conversationId', async (req, res) => {
  try {
    const orders = await prisma.$queryRaw`
      SELECT *
      FROM order_drafts
      WHERE conversation_id = ${req.params.conversationId}
      ORDER BY updated_at DESC
    `;
    return ok(res, orders);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy đơn theo hội thoại:', error);
    return fail(res, 'GET_CONVERSATION_ORDERS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});
