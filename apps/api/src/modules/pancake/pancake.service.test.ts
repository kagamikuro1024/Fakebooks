import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma, { getPrismaClient } from '../../lib/prisma';
import { confirmExpiredOrderDraft } from '../orders/order-workflow.service';
import { resolvePosGeoIds } from './pancake-pos.client';
import { replyInboxImage } from './pancake.client';
import { buildHandoffNote, buildPosIntroResult, buildPosInventoryResult, canCancelPosOrder, shouldRejectNonSalesIntent, submitConfirmedPosOrder } from './pancake.service';
import { extractVietnameseLocation, getMissingAddressParts, mergeExplicitWardCorrection } from '../orders/order-workflow.service';

describe('Pancake POS sales replies', () => {
  afterEach(() => vi.restoreAllMocks());

  it('rejects unrelated general chat instead of advertising the local catalog', () => {
    expect(shouldRejectNonSalesIntent('GENERAL_CHAT', 'Vcl mấy em gái mà')).toBe(true);
    expect(shouldRejectNonSalesIntent('PRODUCT_SEARCH', 'quạt Toshiba')).toBe(false);
  });

  it('builds recommendations only from Pancake POS variations', () => {
    const result = buildPosInventoryResult({
      data: [
        {
          id: 'variation-1',
          product_id: 'product-1',
          display_id: 'POS-1',
          retail_price: 750500,
          remain_quantity: 4,
          product: { name: 'Quạt đứng Toshiba F-LSA10VN', image: null },
        },
      ],
    });

    expect(result.reply).toContain('Quạt đứng Toshiba F-LSA10VN');
    expect(result.reply).not.toContain('Dạ có vài mẫu hợp với mình nè');
    expect(result.retrievedProducts).toHaveLength(1);
    expect(result.retrievedProducts[0]).toMatchObject({
      source: 'pancake-pos',
      productCode: 'POS-1',
      posVariationId: 'variation-1',
      posProductId: 'product-1',
    });
  });

  it('introduces the configured POS product on the first turn', () => {
    const result = buildPosIntroResult({
      data: [
        { id: 'wrong', display_id: 'OTHER', retail_price: 1, remain_quantity: 1, product: { name: 'Other' } },
        { id: 'variation-1', product_id: 'product-1', display_id: 'POS-1', retail_price: 750500, remain_quantity: 4, images: ['https://cdn.example.com/product.png'], product: { name: 'Quạt đứng Toshiba F-LSA10VN' } },
      ],
    }, 'POS-1');

    expect(result.reply).toBe('Dạ shop bên em đang bán Quạt đứng Toshiba F-LSA10VN. Mình có muốn mua không ạ?');
    expect(result.retrievedProducts).toHaveLength(1);
    expect(result.retrievedProducts[0].productCode).toBe('POS-1');
    expect(result.retrievedProducts[0].imageUrl).toBe('https://cdn.example.com/product.png');
    expect(result.tags).toEqual(['mua']);
  });

  it('keeps checkout tags and the POS shipping cancellation boundary deterministic', async () => {
    expect(canCancelPosOrder(9)).toBe(true);
    expect(canCancelPosOrder(2)).toBe(false);

    vi.spyOn(getPrismaClient(), '$queryRaw').mockResolvedValue([{
      id: 'draft-1',
      conversation_id: 'conversation-1',
      status: 'CONFIRMED',
      customer_name: 'Khách hàng',
      phone: '0901234567',
      raw_address: '12 Lê Lợi, phường Bến Nghé, TP.HCM',
      normalized_address: '12 Lê Lợi, phường Bến Nghé, TP.HCM',
      address_validation: { status: 'VALID', addressParts: { commune: 'phường Bến Nghé', province: 'TP.HCM' } },
      items: [{ productId: 'product-1', productCode: 'POS-1', name: 'Sản phẩm', quantity: 1, unitPrice: 100000, lineTotal: 100000, status: 'in_stock', posVariationId: 'variation-1', posProductId: 'product-1' }],
      total_amount: 100000,
      final_confirmation_text: 'AUTO_CONFIRM_30_MINUTES',
      confirmed_at: new Date(),
    }] as any);

    const expired = await confirmExpiredOrderDraft('draft-1');
    expect(expired).not.toBeNull();
    if (!expired) throw new Error('Expected expired draft to be confirmed');
    expect(expired.result.tags).toEqual(['chot']);
    expect(expired.result.debug.orderWorkflow).toBe('confirmed');
  });


  it('uploads and sends the POS product image as Pancake content', async () => {
    vi.spyOn(axios, 'get').mockResolvedValue({
      data: Buffer.from('image'),
      headers: { 'content-type': 'image/png' },
    });
    const post = vi.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { id: 'content-1', success: true } })
      .mockResolvedValueOnce({ data: { success: true } });

    await replyInboxImage('page-1', 'conversation-1', 'https://cdn.example.com/product.png', 'token');

    expect(post.mock.calls[0][0]).toContain('/pages/page-1/upload_contents?');
    expect(post.mock.calls[1][1]).toEqual({ action: 'reply_inbox', content_ids: ['content-1'] });
  });

  it('summarizes only the current AI turn for Pancake handoff', () => {
    const note = buildHandoffNote('Quang Trung', 'ASK_HUMAN', [
      { senderType: 'CUSTOMER', content: 'Quạt điện' },
      { senderType: 'AI', content: 'Mình thích hãng nào ạ?' },
      { senderType: 'CUSTOMER', content: 'Toshiba, dưới 1 triệu' },
      { senderType: 'AI', content: 'Em chuyển nhân viên hỗ trợ.' },
    ]);

    expect(note).toContain('Quang Trung');
    expect(note).toContain('Quạt điện → Toshiba, dưới 1 triệu');
    expect(note).toContain('ASK_HUMAN');
    expect(note).not.toContain('Mình thích hãng nào');
  });

  it('maps collected city, district and ward to Pancake POS shipping ids', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [{ id: '701', name: 'Hồ Chí Minh' }] } })
      .mockResolvedValueOnce({ data: { data: [{ id: '70127', name: 'Quận Tân Bình' }] } })
      .mockResolvedValueOnce({ data: { data: [{ id: '7012727', name: 'Phường 13' }] } });

    await expect(resolvePosGeoIds({ province: 'TP.HCM', district: 'Tân Bình', commune: '13' })).resolves.toEqual({
      province_id: '701',
      district_id: '70127',
      commune_id: '7012727',
      country_code: '84',
    });
  });

  it('maps a migrated Pancake ward to the new two-level address ids', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [
        { id: '701', name: 'Hồ Chí Minh' },
        { id: '84_VN129', name: 'Hồ Chí Minh', is_new: true },
      ] } })
      .mockResolvedValueOnce({ data: { data: [{ id: '84_VN12960', name: 'Phường Tân Bình' }] } });

    await expect(resolvePosGeoIds({ province: 'TP.HCM', district: 'Tân Bình', commune: 'Phường Tân Bình' })).resolves.toEqual({
      province_id: '84_VN129',
      commune_id: '84_VN12960',
      country_code: '84',
    });
  });

  it('merges an explicit ward correction without preserving the stale ward', () => {
    expect(extractVietnameseLocation(
      '38 nui thanh phuong 13 quan tan binh, 38 Núi Thành, P. Thanh Phương, Q. Tân Bình, TP.HCM',
    )).toEqual({ province: 'TP.HCM', district: 'quan tan binh' });
    expect(mergeExplicitWardCorrection(
      '38 nui thanh phuong 13 quan tan binh',
      'phuong tan binh',
    )).toEqual({
      address: '38 nui thanh phường tan binh quan tan binh',
      commune: 'Phường tan binh',
    });
  });

  it('accepts complete old and new address formats', () => {
    expect(getMissingAddressParts('73 Trương Định', {})).toEqual(['phường/xã', 'tỉnh/thành phố']);
    expect(getMissingAddressParts('73 Trương Định, Xuân Hòa, Hồ Chí Minh', {
      commune: 'Xuân Hòa',
      province: 'Hồ Chí Minh',
    })).toEqual([]);
    expect(getMissingAddressParts('38 Núi Thành, Phường 13, Quận Tân Bình, TP.HCM', {
      commune: 'Phường 13',
      district: 'Quận Tân Bình',
      province: 'TP.HCM',
    })).toEqual([]);
  });

  it('submits a confirmed Public API order to Pancake POS', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue({
      metadata: { pancakePosOrderId: 'POS-OLD', pancakePosOrderDraftId: 'draft-old' },
    } as any);
    const update = vi.spyOn(prisma.conversation, 'update').mockResolvedValue({} as any);
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { id: 'POS-123' } } });

    const result = await submitConfirmedPosOrder(
      { pageId: 'page-1' },
      { id: 'conversation-1', externalId: null, customerName: 'Nguyễn Phan Tuấn Anh' },
      {
        reply: 'Đã xác nhận đơn.', confidence: 1, handoff: false, handoffReason: null, tags: [],
        retrievedProducts: [{
          quantity: 1,
          posVariationId: 'variation-1',
          posProductId: 'product-1',
          posWarehouseId: 'warehouse-1',
        }],
        debug: {
          orderDraftId: 'draft-new',
          phone: '0877189925',
          address: '38 Núi Thành, phường 13, quận Tân Bình, TP. Hồ Chí Minh',
        },
      } as any,
    );

    expect(axios.post).toHaveBeenCalledOnce();
    expect(axios.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ custom_id: 'pancake-draft-new' }),
      expect.any(Object),
    );
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      data: { metadata: expect.objectContaining({ pancakePosOrderId: 'POS-123', pancakePosOrderDraftId: 'draft-new' }) },
    }));
    expect(result.reply).toContain('Mã đơn POS: POS-123');
  });
});
