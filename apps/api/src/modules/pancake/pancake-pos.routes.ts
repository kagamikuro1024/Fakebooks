import { Router } from 'express';
import { fail, ok } from '../../lib/response';
import { createPosOrder, listPosInventory, listPosOrders, listPosWarehouses, PosOrderInput } from './pancake-pos.client';

export const pancakePosRouter = Router();

pancakePosRouter.get('/warehouses', async (_req, res) => {
  try {
    return ok(res, await listPosWarehouses());
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy kho Pancake POS:', error.message);
    return fail(res, 'GET_PANCAKE_POS_WAREHOUSES_FAILED', error.message || 'Không lấy được danh sách kho.');
  }
});

pancakePosRouter.get('/inventory', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const pageNumber = typeof req.query.pageNumber === 'string' ? Number(req.query.pageNumber) : undefined;
    const pageSize = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : undefined;
    return ok(res, await listPosInventory({ search, pageNumber, pageSize }));
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy tồn kho Pancake POS:', error.message);
    return fail(res, 'GET_PANCAKE_POS_INVENTORY_FAILED', error.message || 'Không lấy được tồn kho.');
  }
});

pancakePosRouter.get('/orders', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const pageNumber = typeof req.query.pageNumber === 'string' ? Number(req.query.pageNumber) : undefined;
    const pageSize = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : undefined;
    return ok(res, await listPosOrders({ search, pageNumber, pageSize }));
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy đơn Pancake POS:', error.message);
    return fail(res, 'GET_PANCAKE_POS_ORDERS_FAILED', error.message || 'Không lấy được đơn hàng.');
  }
});

pancakePosRouter.post('/orders', async (req, res) => {
  try {
    const body = req.body as PosOrderInput;
    if (!body?.bill_full_name || !body.bill_phone_number || !body.shipping_address || !Array.isArray(body.items)) {
      return fail(res, 'INVALID_PANCAKE_POS_ORDER', 'Thiếu tên, số điện thoại, địa chỉ hoặc sản phẩm.');
    }
    return ok(res, await createPosOrder(body), 201);
  } catch (error: any) {
    console.error('❌ Lỗi khi tạo đơn Pancake POS:', error.message);
    return fail(res, 'CREATE_PANCAKE_POS_ORDER_FAILED', error.message || 'Không tạo được đơn hàng.');
  }
});
