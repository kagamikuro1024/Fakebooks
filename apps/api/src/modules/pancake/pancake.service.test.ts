import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma, { getPrismaClient } from '../../lib/prisma';
import { confirmExpiredOrderDraft } from '../orders/order-workflow.service';
import { formatPosShippingAddress, inferPosGeoNames, posStreetAddress, resolvePosGeoIds } from './pancake-pos.client';
import { fetchMessages, listConversations, replyInboxImages, updateConversationTag } from './pancake.client';
import { buildHandoffNote, buildPosInventoryResult, canCancelPosOrder, latestPancakeCustomerMessageId, pancakeConversationHistory, pancakeConversationNeedsAssistance, pancakeCustomerAddressing, pancakePriceTag, posBundleCode, posProductCodes, shouldRejectNonSalesIntent, submitConfirmedPosOrder } from './pancake.service';
import { buildConfirmationReply, countRecentFieldReasks, currentCustomerAddress, currentCustomerPhone, exactCustomerAddress, extractVietnameseLocation, getMissingAddressParts, isExplicitAddressCorrection, isFinalOrderConfirmation, mergeExplicitWardCorrection, orderItemsFromAiSlots, pendingOrderField, productToOrderItem, reaskDecision, selectProductFromAiSlots } from '../orders/order-workflow.service';
import { validateShippingAddress } from '../orders/address.service';
import { buildInput } from './pancake.routes';
import { listQuickReplyMedia, quickReplyText } from './quick-reply-media';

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

  it('allows the 40x5 product without remapping it to a 30x3 bundle', () => {
    const result = buildPosInventoryResult({ data: [
      { id: 'tng1', display_id: 'TNG1', remain_quantity: -10, product: { name: '1 Thớt Gỗ Tây Bắc 30x3' } },
      { id: 'tng2', display_id: 'TNG2', remain_quantity: -20, product: { name: '2 Thớt Gỗ Tây Bắc 30x3' } },
      { id: 'tgn40', display_id: 'TGN40', remain_quantity: 1, product: { name: 'Thớt Chặt Gỗ Tây Bắc 40x5 cm' } },
    ] }, posProductCodes('TNG1,TNG2'));

    expect(result.retrievedProducts.map((product) => product.productCode)).toEqual(['TNG1', 'TNG2', 'TGN40']);
    expect(posBundleCode(1, 'TGN40')).toBeNull();
    expect(result.retrievedProducts.every((product) => product.status === 'Còn hàng')).toBe(true);
    expect(result.reply).not.toContain('tồn kho');
  });

  it('maps one board to TNG1 and the two-board promotion to TNG2', () => {
    expect(posBundleCode(1)).toBe('TNG1');
    expect(posBundleCode(2)).toBe('TNG2');
    expect(pancakePriceTag(['mua'])).toBe('T 99k pD');
    expect(pancakePriceTag(['chot'])).toBe('Chốt 99k pD');
  });

  it('replies only to the latest new customer message with the whole prior conversation', () => {
    const messages = [
      { id: 'old-customer', inserted_at: '2026-07-29T10:00:00Z', message: 'Shop ơi', from: { id: 'customer-1' } },
      { id: 'old-page', inserted_at: '2026-07-29T10:00:01Z', message: 'Dạ em nghe ạ', from: { id: 'page-1' } },
      { id: 'old-pos', inserted_at: '2026-07-29T10:00:02Z', message: 'POS đã đồng bộ giỏ hàng', from: { id: 'pos-system' } },
      { id: 'latest-customer', inserted_at: '2026-07-29T10:00:03Z', message: 'Giao về Hà Nội nhé', from: { id: 'customer-1' } },
      { id: 'newer-pos', inserted_at: '2026-07-29T10:00:04Z', message: 'POS đã cập nhật', from: { id: 'pos-system' } },
    ] as any;

    const owner = { customerId: 'customer-1' };
    expect(latestPancakeCustomerMessageId(owner, messages.slice(2))).toBe('latest-customer');
    expect(pancakeConversationHistory(owner, messages, 'latest-customer')).toEqual([
      { role: 'customer', content: 'Shop ơi' },
      { role: 'assistant', content: 'Dạ em nghe ạ' },
      { role: 'assistant', content: 'POS đã đồng bộ giỏ hàng' },
    ]);
  });

  it('addresses Pancake customers as anh/chị, never mình', () => {
    expect(pancakeCustomerAddressing('Mình gửi địa chỉ giúp em, em lên đơn cho mình ạ.'))
      .toBe('Anh/chị gửi địa chỉ giúp em, em lên đơn cho anh/chị ạ.');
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


  it('uploads multiple product images and sends them in one Pancake message', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: Buffer.from('image'), headers: { 'content-type': 'image/png' } });
    const post = vi.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { id: 'content-1', success: true } })
      .mockResolvedValueOnce({ data: { id: 'content-2', success: true } })
      .mockResolvedValueOnce({ data: { success: true } });

    await replyInboxImages(
      'page-1',
      'conversation-1',
      ['https://cdn.example.com/one.png', 'https://cdn.example.com/two.png'],
      'token'
    );

    expect(get).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[2][1]).toEqual({ action: 'reply_inbox', content_ids: ['content-1', 'content-2'] });
  });

  it('merges stored images into the quick reply preset catalog', async () => {
    expect(quickReplyText('/xinsdt')).toContain('Số Điện Thoại');
    expect(quickReplyText('/xinsdt')).not.toContain('nhân viên');
    vi.spyOn(getPrismaClient(), '$queryRaw').mockResolvedValue([
      { command: '/feedback', imageUrls: ['/static/quick-replies/feedback.png'] },
    ] as any);

    const presets = await listQuickReplyMedia();

    expect(presets.find((preset) => preset.command === '/feedback')?.imageUrls)
      .toEqual(['/static/quick-replies/feedback.png']);
    expect(presets.find((preset) => preset.command === '/xinsdtdc')).toMatchObject({
      name: 'Xin số điện thoại và địa chỉ',
      description: 'During checkout when both phone number and complete old-format delivery address are missing.',
    });
  });

  it('surfaces Pancake token failures so polling can refresh its cached token', async () => {
    vi.spyOn(axios, 'get').mockResolvedValue({ data: { success: false, message: 'transient' } });

    await expect(listConversations('page-1', 'token')).rejects.toThrow('transient');
    await expect(fetchMessages('page-1', 'conversation-1', 'token')).rejects.toThrow('transient');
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

  it('uses Pancake tags remotely and need assistance as the AI switch', async () => {
    expect(pancakeConversationNeedsAssistance([{ id: 1, text: 'need assistance' }], 'need help')).toBe(true);
    expect(pancakeConversationNeedsAssistance([{ id: 3, text: 'Cần hỗ trợ' }], 'need help')).toBe(true);
    expect(pancakeConversationNeedsAssistance([{ id: 9, text: 'Custom handoff' }], 'need help', '9')).toBe(true);
    expect(pancakeConversationNeedsAssistance([{ id: 2, text: 'mua' }, null], 'need help')).toBe(false);

    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { success: true } });
    await updateConversationTag('page-1', 'conversation-1', 'token', 2, 'add');
    await updateConversationTag('page-1', 'conversation-1', 'token', 2, 'remove');
    expect(post.mock.calls.map((call) => call[1])).toEqual([
      { action: 'add', tag_id: '2' },
      { action: 'remove', tag_id: '2' },
    ]);
  });

  it('allows an existing page warehouse to be cleared', () => {
    const existing = { pageId: 'page-1', warehouseId: 'warehouse-1', enabled: true } as any;
    expect(buildInput({}, existing).warehouseId).toBe('warehouse-1');
    expect(buildInput({ warehouseId: null }, existing).warehouseId).toBeNull();
  });

  it('maps collected city, district and ward to Pancake POS shipping ids', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [
        { id: '701', name: 'Hồ Chí Minh' },
        { id: '84_VN129', name: 'Hồ Chí Minh', is_new: true },
      ] } })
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

    await expect(resolvePosGeoIds({ province: 'TP.HCM', commune: 'Phường Tân Bình' })).resolves.toEqual({
      province_id: '84_VN129',
      commune_id: '84_VN12960',
      country_code: '84',
    });
  });

  it('keeps customer address text and matches an unaccented compact commune through POS geography', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [
        { id: '101', name: 'Hà Nội' },
        { id: '84_VN101', name: 'Hà Nội', is_new: true },
      ] } })
      .mockResolvedValueOnce({ data: { data: [] } })
      .mockResolvedValueOnce({ data: { data: [
        { id: 'ward-1', name: 'Phường Nguyễn Trãi', district_id: 'district-1' },
        { id: 'ward-2', name: 'Xã Nguyễn Trãi', district_id: 'district-2', new_id: '84_VN10154' },
      ] } });

    const raw = 'Nha 13b Ngo149 CuLoc Nguyen Trai Hanoi';
    await expect(validateShippingAddress(raw, { province: 'Hanoi', commune: 'Xã NguyenTrai' })).resolves.toMatchObject({
      status: 'VALID',
      provider: 'pancake_pos_geo',
      rawAddress: raw,
      formattedAddress: 'Nha 13b Ngo149 CuLoc, Xã NguyenTrai, Hanoi',
      geoIds: { province_id: '84_VN101', commune_id: '84_VN10154', country_code: '84' },
    });
  });

  it('validates a one-character LLM ward typo against the POS hierarchy', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [{ id: '701', name: 'Hồ Chí Minh' }] } })
      .mockResolvedValueOnce({ data: { data: [{ id: '70127', name: 'Quận Tân Bình' }] } })
      .mockResolvedValueOnce({ data: { data: [{ id: '7012727', name: 'Phường 13' }] } });

    await expect(resolvePosGeoIds({ province: 'hcm', district: 'quận tân bình', commune: 'phiong 13' }))
      .resolves.toEqual({ province_id: '701', district_id: '70127', commune_id: '7012727', country_code: '84' });
  });

  it('shows one final address with administrative labels in confirmation', () => {
    const address = formatPosShippingAddress('38 Núi Thành phường 13 quận Tân Bình HCM', {
      commune: 'Phường 13', district: 'Quận Tân Bình', province: 'HCM',
    });
    expect(address).toBe('38 Núi Thành, Phường 13, Quận Tân Bình, HCM');
    const reply = buildConfirmationReply('Nguyễn Phan Tuấn Anh', [{
      productId: null, productCode: 'TNG1', name: 'Thớt Gỗ Tây Bắc 30x3', quantity: 1, unitPrice: 100000, lineTotal: 100000, status: null,
    }], '0339857778', 'raw', { status: 'VALID', formattedAddress: address } as any);
    expect(reply).toContain(`Địa chỉ: ${address}`);
    expect(reply).not.toMatch(/Địa chỉ khách gửi|Địa chỉ gợi ý|Hệ thống đã kiểm tra/);
  });

  it('uses the verified ward and district for 13B ngõ 149 Cự Lộc', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { data: [
        { id: '101', name: 'Hà Nội' },
        { id: '84_VN101', name: 'Hà Nội', is_new: true },
      ] } })
      .mockResolvedValueOnce({ data: { data: [] } })
      .mockResolvedValueOnce({ data: { data: [
        { id: 'ward-1', name: 'Phường Nguyễn Trãi' },
        { id: 'ward-2', name: 'Xã Nguyễn Trãi', new_id: '84_VN10154' },
        { id: 'ward-3', name: 'Phường Cù Chính Lan' },
      ] } });

    const raw = '0339857778 Nha 13b ngo 149 culoc nguyen trai';
    const parts = await inferPosGeoNames(raw, {});
    expect(parts.province).toBe('Hà Nội');
    expect(parts.city).toBe('Hà Nội');
    expect(parts.district).toBe('Thanh Xuân');
    expect(parts.commune).toBe('Thượng Đình');
  });

  it('merges an explicit ward correction without preserving the stale ward', () => {
    expect(extractVietnameseLocation('38 núi thành phường 13 quận tân bình hcm'))
      .toEqual({ province: 'hcm', district: 'quận tân bình' });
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
    expect(extractVietnameseLocation('1 đường A, xã B, huyện Thường Tín, TP Hà Nội')).toEqual({
      district: 'huyện Thường Tín',
      province: 'TP Hà Nội',
    });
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

  it('accepts and preserves arbitrary delivery detail before the administrative fields', () => {
    const address = 'giao cạnh cây đa nhà bác Tư, phường 13, quận Tân Bình, TP.HCM';
    const parts = { commune: 'phường 13', district: 'quận Tân Bình', province: 'TP.HCM' };

    expect(exactCustomerAddress(address, parts)).toBe(address);
    expect(getMissingAddressParts(address, parts)).toEqual([]);
    expect(posStreetAddress(address, parts)).toBe('giao cạnh cây đa nhà bác Tư');
  });

  it('delivers two real re-asks before handing off on the next unresolved turn', () => {
    // Moving from product selection to phone collection is not a retry.
    expect(reaskDecision('product', 'phone', 0)).toEqual({ count: 0, handoff: false, track: false });
    expect(reaskDecision('phone', 'phone', 0)).toEqual({ count: 1, handoff: false, track: true });
    expect(reaskDecision('phone', 'phone', 1)).toEqual({ count: 2, handoff: false, track: true });
    expect(reaskDecision('phone', 'phone', 2)).toEqual({ count: 2, handoff: true, track: false });
  });

  it('tracks the re-ask budget against the field the draft is actually waiting on', () => {
    expect(pendingOrderField({ items: [], phone: null })).toBe('product');
    expect(pendingOrderField({ items: [{ productCode: 'TNG1' }], phone: null })).toBe('phone');
    expect(pendingOrderField({ items: [{ productCode: 'TNG1' }], phone: '0398653467' })).toBe('address');
  });

  it('counts retries only within the latest five conversation messages', () => {
    const oldPhoneAsk = { metadata: { reaskField: 'phone' }, createdAt: new Date('2026-08-01') };
    const recent = Array.from({ length: 5 }, () => ({ metadata: null, createdAt: new Date('2026-08-02') }));

    expect(countRecentFieldReasks([...recent, oldPhoneAsk], 'phone')).toBe(0);
    expect(countRecentFieldReasks([recent[0], oldPhoneAsk, ...recent.slice(1)], 'phone')).toBe(1);
    expect(countRecentFieldReasks([oldPhoneAsk], 'address')).toBe(0);
    expect(countRecentFieldReasks([oldPhoneAsk], 'phone', new Date('2026-08-02'))).toBe(0);
  });

  it('preserves an address-only customer correction verbatim', () => {
    expect(exactCustomerAddress('600 ts phường tân bình tphcm', {
      commune: 'phường Tân Bình',
      province: 'TP.HCM',
    })).toBe('600 ts phường tân bình tphcm');
  });

  it('accepts natural concise confirmation without accepting a correction', () => {
    expect(['ok', 'dạ okay nha', 'đúng rồi', 'chốt', 'lên đơn'].every(isFinalOrderConfirmation)).toBe(true);
    expect(isFinalOrderConfirmation('ok nhưng sửa địa chỉ')).toBe(false);
  });

  it('does not treat an address echoed by the model as a confirmation-time correction', () => {
    expect(isExplicitAddressCorrection(
      'xac nhan',
      'Nhà 13B, ngõ 149 Cù Lộc, phường Thượng Đình, quận Thanh Xuân, Hà Nội',
      'Nha 13b ngo 149 culoc nguyen trai ha noi',
      'Thượng Đình',
    )).toBe(false);
  });

  it('does not copy phone or address slots from the previous order into a new one', () => {
    expect(currentCustomerPhone('Đúng', '0398653467')).toBeNull();
    expect(currentCustomerAddress('Đúng', {
      commune: 'Thượng Đình', district: 'Thanh Xuân', province: 'Hà Nội',
    })).toBeNull();
  });

  it('defaults current phone or address details to the one-board TNG1 variant', () => {
    const products = [
      { productCode: 'TNG1', name: '1 Thớt Gỗ Tây Bắc 30x3' },
      { productCode: 'TNG2', name: '2 Thớt Gỗ Tây Bắc 30x3' },
    ] as any;

    expect(selectProductFromAiSlots({ isOrderTurn: true, phone: '0977190026' }, products, [], '0977190026')?.productCode)
      .toBe('TNG1');
    expect(selectProductFromAiSlots({ isOrderTurn: true, address: '38 Núi Thành, phường 13, TP.HCM' }, products, [], '38 Núi Thành, phường 13, TP.HCM')?.productCode)
      .toBe('TNG1');
    expect(selectProductFromAiSlots({ isOrderTurn: true, quantity: 1 }, products, [], 'Cho 1 thớt')?.productCode)
      .toBe('TNG1');
    expect(productToOrderItem({ productCode: 'TNG1', name: '1 Thớt' } as any, 2).quantity).toBe(1);
    expect(productToOrderItem({ productCode: 'TNG2', name: '2 Thớt' } as any, 2).quantity).toBe(1);
  });

  it('keeps non-address lines and a leading phone out of the customer address', () => {
    expect(currentCustomerAddress('0339857778 Nha 13b ngo 149 culoc nguyen trai\ncho 1 cai', {
      commune: 'Thượng Đình', district: 'Thanh Xuân', province: 'Hà Nội',
    })).toBe('Nha 13b ngo 149 culoc nguyen trai');
    expect(currentCustomerAddress('Cho tôi 1 thớt', {
      commune: 'phường 13', district: 'quận Tân Bình', province: 'TPHCM',
    }, 'Cho tôi 1 thớt')).toBeNull();
  });

  it('never reads a product size as a delivery address', () => {
    const parts = { commune: 'phường 13', district: 'quận Tân Bình', province: 'TPHCM' };
    for (const text of ['Mua 1 thớt to', 'cho 2 thớt bé nhé', 'lấy 1 chiếc to']) {
      expect(currentCustomerAddress(text, parts, text)).toBeNull();
    }
    // A real address that happens to mention the product must still parse.
    const combined = 'cho 1 thớt, giao 38 Núi Thành, phường 13, quận Tân Bình';
    expect(currentCustomerAddress(combined, parts, combined)).toBe(combined);
    // "tổ 5" is a genuine address unit, unlike the bare word "to".
    const to = 'tổ 5, thôn Thần Lộ, xã Liêm Hải, Nam Định';
    expect(currentCustomerAddress(to, { commune: 'xã Liêm Hải', province: 'Nam Định' }, to)).toBe(to);
  });

  it('builds one POS line per distinct product the customer asked for', () => {
    const candidates = [
      { id: 'a', productCode: 'TNG1', name: '1 Thớt 30x3', finalPrice: 99000 },
      { id: 'b', productCode: 'TGN40', name: 'Thớt Chặt 40x5', finalPrice: 299000 },
    ] as any;

    const items = orderItemsFromAiSlots({
      isOrderTurn: true,
      items: [{ productCode: 'TGN40', quantity: 1 }, { productCode: 'TNG1', quantity: 1 }],
    }, candidates);

    expect(items.map((item) => item.productCode)).toEqual(['TGN40', 'TNG1']);
    expect(items).toHaveLength(2);
    // An unresolvable line must not silently ship a partial order.
    expect(orderItemsFromAiSlots({
      isOrderTurn: true,
      items: [{ productCode: 'TNG1', quantity: 1 }, { productCode: 'NOPE', quantity: 1 }],
    }, candidates)).toEqual([]);
  });


  it('uses the LLM-extracted address when name and phone share the same line', () => {
    const text = 'Vũ Hồng Quảng- ĐC: Km 21+500, QL 21, thôn Thần Lộ, xã Liêm Hải- Trực Ninh- Nam Định. SĐT: 0915321565';
    const address = 'Km 21+500, QL 21, thôn Thần Lộ, xã Liêm Hải, Trực Ninh, Nam Định';

    expect(currentCustomerAddress(text, {
      commune: 'xã Liêm Hải', district: 'Trực Ninh', province: 'Nam Định',
    }, address)).toBe(address);
  });

  it('submits a confirmed Public API order to Pancake POS', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue({
      metadata: { pancakePosOrderId: 'POS-OLD', pancakePosOrderDraftId: 'draft-old' },
    } as any);
    const update = vi.spyOn(prisma.conversation, 'update').mockResolvedValue({} as any);
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { id: 'POS-123' } } });

    const result = await submitConfirmedPosOrder(
      { pageId: 'page-1', warehouseId: 'page-warehouse' },
      { id: 'conversation-1', externalId: null, customerName: 'Nguyễn Phan Tuấn Anh' },
      {
        reply: 'Đã xác nhận đơn.', confidence: 1, handoff: false, handoffReason: null, tags: [],
        retrievedProducts: [{
          quantity: 1,
          posVariationId: 'variation-1',
          posProductId: 'product-1',
          posWarehouseId: 'product-warehouse',
        }],
        debug: {
          orderDraftId: 'draft-new',
          phone: '0877189925',
          address: '38 Núi Thành, phường 13, quận Tân Bình, TP. Hồ Chí Minh',
          addressValidation: {
            addressParts: { commune: 'Phường 13', district: 'Quận Tân Bình', province: 'TP. Hồ Chí Minh' },
            geoIds: { province_id: '701', district_id: '70127', commune_id: '7012727', country_code: '84' },
          },
        },
      } as any,
    );

    expect(axios.post).toHaveBeenCalledOnce();
    expect(axios.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        custom_id: 'pancake-draft-new',
        warehouse_id: 'page-warehouse',
        shipping_address: expect.objectContaining({ address: '38 Núi Thành', full_address: '38 Núi Thành' }),
      }),
      expect.any(Object),
    );
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      data: { metadata: expect.objectContaining({ pancakePosOrderId: 'POS-123', pancakePosOrderDraftId: 'draft-new' }) },
    }));
    expect(result.reply).toContain('Mã đơn POS: POS-123');
  });
});
