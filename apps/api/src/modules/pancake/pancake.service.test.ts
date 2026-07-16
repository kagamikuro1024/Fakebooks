import axios from 'axios';
import { describe, expect, it, vi } from 'vitest';
import prisma from '../../lib/prisma';
import { resolvePosGeoIds } from './pancake-pos.client';
import { buildHandoffNote, buildPosIntroResult, buildPosInventoryResult, shouldRejectNonSalesIntent, submitConfirmedPosOrder } from './pancake.service';
import { extractVietnameseLocation, getMissingAddressParts, mergeExplicitWardCorrection } from '../orders/order-workflow.service';

describe('Pancake POS sales replies', () => {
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
        { id: 'variation-1', product_id: 'product-1', display_id: 'POS-1', retail_price: 750500, remain_quantity: 4, product: { name: 'Quạt đứng Toshiba F-LSA10VN' } },
      ],
    }, 'POS-1');

    expect(result.reply).toBe('Dạ shop bên em đang bán Quạt đứng Toshiba F-LSA10VN. Mình có muốn mua không ạ?');
    expect(result.retrievedProducts).toHaveLength(1);
    expect(result.retrievedProducts[0].productCode).toBe('POS-1');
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
