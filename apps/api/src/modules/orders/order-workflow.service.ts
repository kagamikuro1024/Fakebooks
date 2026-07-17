import { ProductDTO } from '@fakebook/shared';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../../lib/prisma';
import { env } from '../../config/env';
import { AddressValidationResult, validateShippingAddress } from './address.service';

const ACTIVE_ORDER_STATUSES = ['DRAFT', 'ADDRESS_NEEDS_FIX', 'AWAITING_FINAL_CONFIRMATION'];
let orderDraftStorageAvailable: boolean | null = null;
let orderDraftStorageWarningLogged = false;

export interface OrderWorkflowConversation {
  id: string;
  customerName: string | null;
}

export interface OrderWorkflowInput {
  conversation: OrderWorkflowConversation;
  text: string;
  allowStart?: boolean;
  aiResult?: {
    handoff?: boolean;
    handoffReason?: string | null;
    tags?: string[];
    retrievedProducts?: ProductDTO[];
    debug?: Record<string, any>;
  };
}

export interface OrderWorkflowResult {
  reply: string;
  confidence: number;
  handoff: boolean;
  handoffReason: string | null;
  tags: string[];
  products: ProductDTO[];
  draft: {
    id: string;
    status: string;
  };
  debug: Record<string, any>;
}

interface OrderItem {
  productId: string | null;
  productCode: string;
  name: string;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
  status: string | null;
  posVariationId?: string;
  posProductId?: string;
  posWarehouseId?: string;
  posVariationInfo?: Record<string, unknown>;
}

interface OrderDraftRecord {
  id: string;
  conversationId: string;
  status: string;
  customerName: string | null;
  phone: string | null;
  rawAddress: string | null;
  normalizedAddress: string | null;
  addressValidation: AddressValidationResult | null;
  items: unknown;
  totalAmount: number | null;
  finalConfirmationText: string | null;
  confirmedAt: Date | null;
}

interface OrderDraftRow {
  id: string;
  conversation_id: string;
  status: string;
  customer_name: string | null;
  phone: string | null;
  raw_address: string | null;
  normalized_address: string | null;
  address_validation: AddressValidationResult | null;
  items: unknown;
  total_amount: number | string | null;
  final_confirmation_text: string | null;
  confirmed_at: Date | null;
}

interface OrderDraftPatch {
  status?: string;
  customerName?: string | null;
  phone?: string | null;
  rawAddress?: string | null;
  normalizedAddress?: string | null;
  addressValidation?: AddressValidationResult | null;
  items?: unknown;
  totalAmount?: number | null;
  finalConfirmationText?: string | null;
  confirmedAt?: Date | null;
}

interface AiOrderSlots {
  isOrderTurn?: boolean;
  selectedProductIndex?: number | null;
  selectedProductName?: string | null;
  productCode?: string | null;
  quantity?: number | null;
  phone?: string | null;
  address?: string | null;
  province?: string | null;
  district?: string | null;
  commune?: string | null;
  confirmation?: 'confirm' | 'reject' | null;
  wantsChange?: boolean | null;
  needsHuman?: boolean | null;
  confidence?: number | null;
  reason?: string | null;
}

function isMissingOrderDraftsTableError(error: unknown): boolean {
  const candidate = error as { code?: string; meta?: { code?: string; message?: string }; message?: string };
  const message = `${candidate?.message || ''} ${candidate?.meta?.message || ''}`;
  return (
    candidate?.meta?.code === '42P01' ||
    (candidate?.code === 'P2010' && message.includes('order_drafts')) ||
    message.includes('relation "order_drafts" does not exist')
  );
}

function markOrderDraftStorageUnavailable(error?: unknown): void {
  orderDraftStorageAvailable = false;
  if (orderDraftStorageWarningLogged) return;

  const candidate = error as { message?: string; meta?: { message?: string } };
  const detail = candidate?.meta?.message || candidate?.message || 'order_drafts table is missing';
  console.warn(`[OrderWorkflow] Disabled until migration is applied: ${detail}`);
  orderDraftStorageWarningLogged = true;
}

async function orderDraftStorageReady(): Promise<boolean> {
  if (orderDraftStorageAvailable != null) return orderDraftStorageAvailable;

  try {
    const rows = await prisma.$queryRaw<{ exists: boolean }[]>`
      SELECT to_regclass('order_drafts') IS NOT NULL AS exists
    `;
    orderDraftStorageAvailable = Boolean(rows[0]?.exists);
    if (!orderDraftStorageAvailable) {
      markOrderDraftStorageUnavailable();
    }
    return orderDraftStorageAvailable;
  } catch (error) {
    if (isMissingOrderDraftsTableError(error)) {
      markOrderDraftStorageUnavailable(error);
      return false;
    }
    throw error;
  }
}

function buildOrderWorkflowUnavailableResult(input: OrderWorkflowInput, reason: string): OrderWorkflowResult {
  return {
    reply: 'Dạ em đã nhận thông tin đặt hàng của mình. Em chuyển nhân viên kiểm tra và lên đơn giúp mình cho chắc chắn ạ.',
    confidence: 0.8,
    handoff: true,
    handoffReason: 'ORDER_INTENT',
    tags: ['Cần chốt đơn', 'Cần cấu hình đơn hàng'],
    products: (input.aiResult?.retrievedProducts || []).slice(0, 3),
    draft: { id: 'unavailable', status: 'NEEDS_ASSISTANCE' },
    debug: { orderWorkflow: 'storage_unavailable', reason },
  };
}

function mapOrderDraftRow(row: OrderDraftRow): OrderDraftRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    status: row.status,
    customerName: row.customer_name,
    phone: row.phone,
    rawAddress: row.raw_address,
    normalizedAddress: row.normalized_address,
    addressValidation: row.address_validation,
    items: row.items,
    totalAmount: row.total_amount == null ? null : Number(row.total_amount),
    finalConfirmationText: row.final_confirmation_text,
    confirmedAt: row.confirmed_at,
  };
}

async function findActiveDraft(conversationId: string): Promise<OrderDraftRecord | null> {
  const rows = await prisma.$queryRaw<OrderDraftRow[]>`
    SELECT *
    FROM order_drafts
    WHERE conversation_id = ${conversationId}
      AND status IN ('DRAFT', 'ADDRESS_NEEDS_FIX', 'AWAITING_FINAL_CONFIRMATION')
    ORDER BY updated_at DESC
    LIMIT 1
  `;
  return rows[0] ? mapOrderDraftRow(rows[0]) : null;
}

async function createDraft(conversation: OrderWorkflowConversation): Promise<OrderDraftRecord> {
  const rows = await prisma.$queryRaw<OrderDraftRow[]>`
    INSERT INTO order_drafts (id, conversation_id, status, customer_name, items, created_at, updated_at)
    VALUES (${uuidv4()}, ${conversation.id}, 'DRAFT', ${conversation.customerName}, ${JSON.stringify([])}::jsonb, now(), now())
    RETURNING *
  `;
  return mapOrderDraftRow(rows[0]);
}

async function saveDraft(draft: OrderDraftRecord, patch: OrderDraftPatch): Promise<OrderDraftRecord> {
  const next = {
    status: patch.status ?? draft.status,
    customerName: patch.customerName !== undefined ? patch.customerName : draft.customerName,
    phone: patch.phone !== undefined ? patch.phone : draft.phone,
    rawAddress: patch.rawAddress !== undefined ? patch.rawAddress : draft.rawAddress,
    normalizedAddress: patch.normalizedAddress !== undefined ? patch.normalizedAddress : draft.normalizedAddress,
    addressValidation: patch.addressValidation !== undefined ? patch.addressValidation : draft.addressValidation,
    items: patch.items !== undefined ? patch.items : draft.items,
    totalAmount: patch.totalAmount !== undefined ? patch.totalAmount : draft.totalAmount,
    finalConfirmationText: patch.finalConfirmationText !== undefined ? patch.finalConfirmationText : draft.finalConfirmationText,
    confirmedAt: patch.confirmedAt !== undefined ? patch.confirmedAt : draft.confirmedAt,
  };
  const rows = await prisma.$queryRaw<OrderDraftRow[]>`
    UPDATE order_drafts
    SET status = ${next.status},
        customer_name = ${next.customerName},
        phone = ${next.phone},
        raw_address = ${next.rawAddress},
        normalized_address = ${next.normalizedAddress},
        address_validation = ${JSON.stringify(next.addressValidation)}::jsonb,
        items = ${JSON.stringify(next.items)}::jsonb,
        total_amount = ${next.totalAmount},
        final_confirmation_text = ${next.finalConfirmationText},
        confirmed_at = ${next.confirmedAt},
        updated_at = now()
    WHERE id = ${draft.id}
    RETURNING *
  `;
  return mapOrderDraftRow(rows[0]);
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

const PRODUCT_CHANGE_RE = /\b(?:(?:mua|lay|chon|xem|tim|kiem|doi)(?:\s+(?:sang|qua|lai))?\s+(?:cai|mau|mon|san pham|loai|hang)\s+khac|(?:cai|mau|mon|san pham|loai|hang)\s+khac|khong\s+(?:lay|chot|mua|thich|ung))\b/;
const BARE_ORDER_REJECTION_RE = /^(?:khong|ko|k|hong|thoi|bo qua|khong dau|khong can|khong nua|huy|huy don)(?:\s+(?:a|nha|nhe|shop|em|anh|chi))*$/;

function isProductChangeRequest(text: string): boolean {
  return PRODUCT_CHANGE_RE.test(normalize(text));
}

function isBareOrderRejection(text: string): boolean {
  return BARE_ORDER_REJECTION_RE.test(normalize(text));
}

function buildProductChangeResult(
  draft: { id: string; status: string },
  reason: string
): OrderWorkflowResult {
  return {
    reply:
      'Dạ được ạ. Mình muốn xem sang món nào, hay cho em xin tầm giá để em gợi ý lại cho đúng nhu cầu nhé?',
    confidence: 0.9,
    handoff: false,
    handoffReason: null,
    tags: [],
    products: [],
    draft,
    debug: { orderWorkflow: 'product_selection_declined', orderDraftId: draft.id, reason },
  };
}

function productPrice(product: ProductDTO): number | null {
  const value = product.finalPrice ?? product.price;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function productToOrderItem(product: ProductDTO, quantity: number): OrderItem {
  const unitPrice = productPrice(product);
  return {
    productId: product.id || null,
    productCode: product.productCode,
    name: product.name,
    quantity,
    unitPrice,
    lineTotal: unitPrice == null ? null : unitPrice * quantity,
    status: product.status,
    posVariationId: String((product as any).posVariationId || '').trim() || undefined,
    posProductId: String((product as any).posProductId || '').trim() || undefined,
    posWarehouseId: String((product as any).posWarehouseId || '').trim() || undefined,
    posVariationInfo: (product as any).posVariationInfo || undefined,
  };
}

function itemsFromJson(value: unknown): OrderItem[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') as OrderItem[] : [];
}

function uniqueProducts(products: ProductDTO[]): ProductDTO[] {
  const seen = new Set<string>();
  const result: ProductDTO[] = [];
  for (const product of products) {
    const key = product.productCode || product.id;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(product);
  }
  return result;
}

async function getLastProductCandidates(conversationId: string): Promise<ProductDTO[]> {
  const message = await prisma.message.findFirst({
    where: { conversationId, messageType: 'product_cards' },
    orderBy: { createdAt: 'desc' },
  });
  const metadata = message?.metadata as { products?: ProductDTO[] } | null;
  return Array.isArray(metadata?.products) ? metadata.products : [];
}

function getAiOrderSlots(input: OrderWorkflowInput): AiOrderSlots | null {
  const raw = input.aiResult?.debug?.orderSlots;
  if (!raw || typeof raw !== 'object') return null;
  return raw as AiOrderSlots;
}

function hasUsableAiOrderSlots(slots: AiOrderSlots | null): boolean {
  if (!slots?.isOrderTurn) return false;
  const confidence = typeof slots.confidence === 'number' ? slots.confidence : 1;
  return confidence >= 0.45;
}

function normalizeSlotString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function extractVietnameseLocation(address: string | null): { province: string | null; district: string | null } {
  if (!address) return { province: null, district: null };
  const district = address.match(/(?:^|[,\s])((?:quận|quan|q\.?)\s*[^,]+?)(?=\s+(?:tỉnh|tinh|thành phố|thanh pho|tp\.?)\s*|,|$)/iu)?.[1]?.trim() || null;
  const province = address.match(/(?:^|[,\s])((?:tỉnh|tinh|thành phố|thanh pho|tp\.?)\s*[^,]+)\s*$/iu)?.[1]?.trim() || null;
  return { province, district };
}

export function mergeExplicitWardCorrection(address: string | null, text: string): { address: string; commune: string } | null {
  const match = text.match(/^\s*(?:phường|phuong|p\.?)\s+(.+?)\s*$/iu);
  const commune = match?.[1]?.trim();
  if (!address || !commune || /\b(?:quận|quan|q\.?|huyện|huyen|tỉnh|tinh|thành phố|thanh pho|tp\.?)\b/iu.test(commune)) return null;

  const ward = /(?:\s|,)(?:phường|phuong|p\.?)\s+.*?(?=\s+(?:quận|quan|q\.?|huyện|huyen|thị xã|thi xa|thành phố|thanh pho|tp\.?)\s*|$)/iu;
  if (!ward.test(address)) return null;
  return {
    address: address.replace(ward, ` phường ${commune}`).trim(),
    commune: `Phường ${commune}`,
  };
}

function withAddressParts(validation: AddressValidationResult, slots: AiOrderSlots | null): AddressValidationResult {
  return {
    ...validation,
    addressParts: {
      province: normalizeSlotString(slots?.province),
      district: normalizeSlotString(slots?.district),
      commune: normalizeSlotString(slots?.commune),
    },
  };
}

function normalizeSlotPhone(value: unknown): string | null {
  const phone = normalizeSlotString(value);
  return phone ? phone.replace(/[\s.-]/g, '') : null;
}

function normalizeSlotQuantity(value: unknown): number | null {
  const quantity = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(quantity) && quantity > 0 && quantity <= 99 ? quantity : null;
}

function productNameScore(candidateName: string, selectedName: string): number {
  const candidateTokens = new Set(normalize(candidateName).split(/[^a-z0-9]+/).filter((token) => token.length >= 2));
  const selectedTokens = normalize(selectedName).split(/[^a-z0-9]+/).filter((token) => token.length >= 2);
  if (!candidateTokens.size || !selectedTokens.length) return 0;

  const matched = selectedTokens.filter((token) => candidateTokens.has(token)).length;
  return matched / selectedTokens.length;
}

function selectProductFromAiSlots(slots: AiOrderSlots | null, candidates: ProductDTO[], existingItems: OrderItem[]): ProductDTO | null {
  if (!hasUsableAiOrderSlots(slots)) return null;

  const productCode = normalizeSlotString(slots?.productCode);
  if (productCode) {
    const byCode = candidates.find((product) => product.productCode?.toUpperCase() === productCode.toUpperCase());
    if (byCode) return byCode;
  }

  const index = normalizeSlotQuantity(slots?.selectedProductIndex);
  if (index != null && candidates[index - 1]) return candidates[index - 1];

  const selectedName = normalizeSlotString(slots?.selectedProductName);
  if (selectedName) {
    const scored = candidates
      .map((product) => ({ product, score: productNameScore(product.name, selectedName) }))
      .sort((left, right) => right.score - left.score);
    if (scored[0]?.score >= 0.5) return scored[0].product;
  }

  if (existingItems.length > 0) return null;
  return null;
}

function formatMoney(value: number | null): string {
  if (value == null) return 'chưa có giá';
  return `${Math.round(value).toLocaleString('vi-VN')}đ`;
}

function formatProductChoices(products: ProductDTO[]): string {
  if (!products.length) return '';
  return products
    .slice(0, 3)
    .map((product, index) => `${index + 1}. ${product.name} - ${formatMoney(productPrice(product))}`)
    .join('\n');
}

function formatItems(items: OrderItem[]): string {
  return items
    .map((item) => `- ${item.name} x${item.quantity} (${formatMoney(item.unitPrice)})`)
    .join('\n');
}

function totalAmount(items: OrderItem[]): number | null {
  const totals = items.map((item) => item.lineTotal).filter((value): value is number => typeof value === 'number');
  return totals.length ? totals.reduce((sum, value) => sum + value, 0) : null;
}

function addressDisplayTokens(value: string | null): string[] {
  if (!value) return [];
  return normalize(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

type AddressParts = NonNullable<AddressValidationResult['addressParts']>;

function hasStreetAddress(value: string | null): boolean {
  if (!value) return false;
  const compact = value.replace(/\s+/g, ' ').trim();
  return compact.length >= 6
    && /(?:^|[\s,])\d+[a-z]?(?:\/\d+[a-z]?)?(?=\s|,|\.|$)/i.test(compact)
    && addressDisplayTokens(value).length >= 3;
}

export function getMissingAddressParts(value: string | null, parts: AddressParts): string[] {
  return [
    ...(!hasStreetAddress(value) ? ['số nhà và tên đường'] : []),
    ...(!normalizeSlotString(parts.commune) ? ['phường/xã'] : []),
    ...(!normalizeSlotString(parts.province) ? ['tỉnh/thành phố'] : []),
  ];
}

function isIncompleteAddress(value: string | null, parts: AddressParts): boolean {
  return getMissingAddressParts(value, parts).length > 0;
}

function displayOrderAddress(rawAddress: string | null, normalizedAddress: string | null): string | null {
  if (!normalizedAddress) return rawAddress;
  if (addressDisplayTokens(normalizedAddress).length < 3) return rawAddress || normalizedAddress;
  return normalizedAddress;
}

function productsFromItems(items: OrderItem[]): ProductDTO[] {
  return items.map((item) => ({
    id: item.productId || item.productCode,
    productCode: item.productCode,
    name: item.name,
    imageUrl: null,
    imageSource: 'NONE',
    quantity: item.quantity,
    status: item.status,
    description: null,
    price: item.unitPrice,
    discountPercent: null,
    finalPrice: item.unitPrice,
    brand: null,
    warranty: null,
    dimensions: null,
    color: null,
    source: null,
    productUrl: null,
    posVariationId: item.posVariationId,
    posProductId: item.posProductId,
    posWarehouseId: item.posWarehouseId,
    posVariationInfo: item.posVariationInfo,
  }));
}

function buildConfirmationReply(
  customerName: string | null,
  items: OrderItem[],
  phone: string,
  rawAddress: string,
  validation: AddressValidationResult
): string {
  const displayName = customerName || 'Khách hàng';
  const total = totalAmount(items);
  const validatedAddress = displayOrderAddress(rawAddress, validation.formattedAddress) || rawAddress;
  const hasDistinctSuggestion = Boolean(validation.formattedAddress) && validatedAddress !== rawAddress;

  let addressNote: string;
  let addressLines: string;
  if (validation.status === 'VALID') {
    addressNote = 'Hệ thống đã kiểm tra được địa chỉ này.';
    addressLines = hasDistinctSuggestion
      ? `Địa chỉ khách gửi: ${rawAddress}\nĐịa chỉ gợi ý: ${validatedAddress}\n`
      : `Địa chỉ giao: ${validatedAddress}\n`;
  } else if (validation.status === 'CONFIRM' && hasDistinctSuggestion) {
    addressNote = 'Hệ thống có gợi ý địa chỉ dưới đây, mình kiểm tra lại giúp em nhé.';
    addressLines = `Địa chỉ khách gửi: ${rawAddress}\nĐịa chỉ gợi ý: ${validatedAddress}\n`;
  } else {
    addressNote = 'Hệ thống chưa kiểm tra được địa chỉ này tự động, mình xem giúp em địa chỉ bên dưới có đúng chưa nhé.';
    addressLines = `Địa chỉ giao: ${rawAddress}\n`;
  }

  return (
    `Dạ em kiểm tra thông tin đơn rồi ạ.\n\n` +
    `Người nhận: ${displayName}\n` +
    `SĐT: ${phone}\n` +
    `Sản phẩm:\n${formatItems(items)}\n` +
    `Tạm tính: ${formatMoney(total)}\n` +
    `${addressLines}` +
    `${addressNote}\n\n` +
    `Nếu đúng, mình nhắn "xác nhận" để em lên đơn. Nếu sai, mình gửi lại phần cần sửa giúp em ạ.`
  );
}

function buildConfirmedReply(items: OrderItem[], phone: string | null, address: string | null): string {
  return (
    `Dạ em đã ghi nhận đơn hàng cho mình rồi ạ.\n\n` +
    `Sản phẩm:\n${formatItems(items)}\n` +
    `SĐT: ${phone || 'chưa có'}\n` +
    `Địa chỉ giao: ${address || 'chưa có'}\n\n` +
    `Shop sẽ xử lý đơn và liên hệ nếu cần bổ sung thông tin ạ.`
  );
}

function isAiOrderIntent(aiResult: OrderWorkflowInput['aiResult']): boolean {
  if (!aiResult) return false;
  return aiResult.handoffReason === 'ORDER_INTENT' || aiResult.debug?.intent === 'ORDER_INTENT' || Boolean(aiResult.debug?.orderSlots?.isOrderTurn);
}

async function getOrCreateDraft(input: OrderWorkflowInput) {
  const active = await findActiveDraft(input.conversation.id);
  if (active) return active;
  return createDraft(input.conversation);
}

export async function getActiveOrderWorkflowState(conversationId: string): Promise<{ active: boolean; status: string | null }> {
  if (env.ORDER_FLOW_ENABLED !== 'true') return { active: false, status: null };
  const storageReady = await orderDraftStorageReady();
  if (!storageReady) return { active: false, status: null };

  const active = await findActiveDraft(conversationId);
  return { active: Boolean(active), status: active?.status || null };
}

export async function maybeHandleOrderWorkflow(input: OrderWorkflowInput): Promise<OrderWorkflowResult | null> {
  if (env.ORDER_FLOW_ENABLED !== 'true') return null;

  try {
    return await handleOrderWorkflow(input);
  } catch (error) {
    if (isMissingOrderDraftsTableError(error)) {
      markOrderDraftStorageUnavailable(error);
      if (input.allowStart && isAiOrderIntent(input.aiResult)) {
        return buildOrderWorkflowUnavailableResult(input, 'missing_order_drafts_table');
      }
      return null;
    }
    throw error;
  }
}

async function handleOrderWorkflow(input: OrderWorkflowInput): Promise<OrderWorkflowResult | null> {
  let slots = getAiOrderSlots(input);
  const productChangeRequested = isProductChangeRequest(input.text);
  const bareOrderRejected = isBareOrderRejection(input.text);
  const declinesCurrentSelection = productChangeRequested || bareOrderRejected;
  const storageReady = await orderDraftStorageReady();
  if (!storageReady) {
    if (input.allowStart && (productChangeRequested || (bareOrderRejected && isAiOrderIntent(input.aiResult)))) {
      return buildProductChangeResult({ id: 'unavailable', status: 'NOT_STARTED' }, 'storage_unavailable_product_change');
    }
    if (input.allowStart && isAiOrderIntent(input.aiResult)) {
      return buildOrderWorkflowUnavailableResult(input, 'missing_order_drafts_table');
    }
    return null;
  }

  const activeDraft = await findActiveDraft(input.conversation.id);

  if (!activeDraft && input.allowStart && (productChangeRequested || (bareOrderRejected && isAiOrderIntent(input.aiResult)))) {
    return buildProductChangeResult({ id: 'none', status: 'NOT_STARTED' }, 'product_change_without_active_draft');
  }

  const shouldStart = Boolean(activeDraft) || Boolean(input.allowStart && isAiOrderIntent(input.aiResult));
  if (!shouldStart) return null;

  if (activeDraft?.status === 'AWAITING_FINAL_CONFIRMATION') {
    const items = itemsFromJson(activeDraft.items);
    if (isProductChangeRequest(input.text)) {
      const updated = await saveDraft(activeDraft, { status: 'CANCELLED' });
      return buildProductChangeResult({ id: updated.id, status: updated.status }, 'product_change_at_final_confirmation');
    }

    const wardCorrection = mergeExplicitWardCorrection(activeDraft.rawAddress, input.text);
    if (wardCorrection) {
      const previousParts = (activeDraft.addressValidation as AddressValidationResult | null)?.addressParts;
      const location = extractVietnameseLocation([activeDraft.rawAddress, activeDraft.normalizedAddress].filter(Boolean).join(', '));
      slots = {
        ...(slots || {}),
        isOrderTurn: true,
        address: wardCorrection.address,
        province: slots?.province || previousParts?.province || location.province,
        district: slots?.district || previousParts?.district || location.district,
        commune: wardCorrection.commune,
        wantsChange: true,
        confidence: 1,
      };
    }

    const correctedAddress = normalizeSlotString(slots?.address);
    if (correctedAddress && correctedAddress !== activeDraft.rawAddress) {
      await saveDraft(activeDraft, {
        status: 'DRAFT',
        rawAddress: null,
        normalizedAddress: null,
        addressValidation: null,
      });
      return handleOrderWorkflow({
        ...input,
        aiResult: {
          ...input.aiResult,
          debug: { ...input.aiResult?.debug, orderSlots: slots },
        },
      });
    }

    if (slots?.confirmation === 'confirm') {
      const missingAddressParts = getMissingAddressParts(
        activeDraft.rawAddress,
        activeDraft.addressValidation?.addressParts || {},
      );
      if (missingAddressParts.length) {
        const updated = await saveDraft(activeDraft, {
          status: 'ADDRESS_NEEDS_FIX',
          normalizedAddress: null,
          addressValidation: null,
        });
        return {
          reply: `Dạ địa chỉ mình gửi còn thiếu ${missingAddressParts.join(' và ')} ạ. Mình gửi lại giúp em địa chỉ cũ đầy đủ có phường/xã, quận/huyện và tỉnh/thành phố trước khi em lên đơn nhé?`,
          confidence: 0.95,
          handoff: false,
          handoffReason: null,
          tags: ['Cần địa chỉ', 'Cần sửa địa chỉ', 'mua'],
          products: productsFromItems(items),
          draft: { id: updated.id, status: updated.status },
          debug: { orderWorkflow: 'incomplete_address_after_confirmation', orderDraftId: updated.id },
        };
      }
      const confirmedAddress = displayOrderAddress(activeDraft.rawAddress, activeDraft.normalizedAddress);
      const updated = await saveDraft(activeDraft, {
        status: 'CONFIRMED',
        normalizedAddress: confirmedAddress,
        confirmedAt: new Date(),
        finalConfirmationText: input.text.trim(),
      });
      return {
        reply: buildConfirmedReply(items, activeDraft.phone, confirmedAddress),
        confidence: 0.96,
        handoff: false,
        handoffReason: null,
        tags: ['Đã xác nhận đơn', 'chot'],
        products: productsFromItems(items),
        draft: { id: updated.id, status: updated.status },
        debug: {
          orderWorkflow: 'confirmed',
          orderDraftId: updated.id,
          phone: activeDraft.phone,
          address: confirmedAddress,
          addressValidation: activeDraft.addressValidation,
        },
      };
    }

    if (slots?.confirmation === 'reject' || slots?.wantsChange || isBareOrderRejection(input.text)) {
      const updated = await saveDraft(activeDraft, { status: 'DRAFT' });
      return {
        reply: 'Dạ mình gửi lại giúp em thông tin cần sửa nhé: sản phẩm, số điện thoại hoặc địa chỉ giao hàng ạ.',
        confidence: 0.88,
        handoff: false,
        handoffReason: null,
        tags: ['Cần sửa đơn', 'mua'],
        products: productsFromItems(items),
        draft: { id: updated.id, status: updated.status },
        debug: { orderWorkflow: 'confirmation_rejected', orderDraftId: updated.id },
      };
    }

    return null;
  }

  const draft = activeDraft || await getOrCreateDraft(input);
  const existingItems = itemsFromJson(draft.items);
  if (activeDraft && declinesCurrentSelection) {
    const updated = await saveDraft(activeDraft, { status: 'CANCELLED' });
    return buildProductChangeResult({ id: updated.id, status: updated.status }, 'active_draft_product_change');
  }

  const aiProducts = input.aiResult?.retrievedProducts || [];
  const lastProducts = await getLastProductCandidates(input.conversation.id);
  const candidates = uniqueProducts([...lastProducts, ...aiProducts]);
  if (activeDraft && !hasUsableAiOrderSlots(slots) && !normalizeSlotString(slots?.address)) {
    return null;
  }

  const quantity = normalizeSlotQuantity(slots?.quantity) || existingItems[0]?.quantity || 1;
  const selectedProduct = selectProductFromAiSlots(slots, candidates, existingItems);
  const items = selectedProduct
    ? [productToOrderItem(selectedProduct, quantity)]
    : existingItems.length
      ? existingItems.map((item, index) => index === 0 ? { ...item, quantity, lineTotal: item.unitPrice == null ? null : item.unitPrice * quantity } : item)
      : [];

  const phone = normalizeSlotPhone(slots?.phone) || draft.phone;
  const slotAddress = normalizeSlotString(slots?.address);
  const addressParts: AddressParts = {
    province: normalizeSlotString(slots?.province),
    district: normalizeSlotString(slots?.district),
    commune: normalizeSlotString(slots?.commune),
  };
  const draftAddress = draft.rawAddress;
  const rawAddress = draft.status === 'ADDRESS_NEEDS_FIX' && hasStreetAddress(draftAddress) && !hasStreetAddress(slotAddress)
    ? [draftAddress, slotAddress, addressParts.commune, addressParts.province].filter(Boolean).join(', ')
    : slotAddress || draftAddress;
  const missingAddressParts = getMissingAddressParts(rawAddress, addressParts);
  let validation = draft.addressValidation as AddressValidationResult | null;

  if (rawAddress && rawAddress !== draft.rawAddress && !isIncompleteAddress(rawAddress, addressParts)) {
    validation = withAddressParts(await validateShippingAddress(rawAddress), slots);
  } else if (rawAddress && isIncompleteAddress(rawAddress, addressParts)) {
    validation = null;
  }

  if (!items.length) {
    const choices = formatProductChoices(candidates);
    const updated = await saveDraft(draft, { status: 'DRAFT', customerName: input.conversation.customerName });
    return {
      reply: choices
        ? `Dạ mình muốn chốt mẫu nào trong các mẫu vừa xem ạ?\n${choices}\n\nMình nhắn số mẫu giúp em nhé.`
        : 'Dạ mình muốn đặt mẫu nào ạ? Mình gửi giúp em tên/mã sản phẩm hoặc chọn lại từ danh sách em vừa tư vấn nhé.',
      confidence: 0.82,
      handoff: false,
      handoffReason: null,
      tags: ['Cần chọn sản phẩm', 'mua'],
      products: candidates.slice(0, 3),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'missing_product', orderDraftId: updated.id },
    };
  }

  if (!phone) {
    const updated = await saveDraft(draft, {
      status: 'DRAFT',
      customerName: input.conversation.customerName,
      items,
      totalAmount: totalAmount(items),
    });
    return {
      reply: `Dạ em chốt ${items[0].name} cho mình được ạ. Mình cho em xin số điện thoại nhận hàng nhé?`,
      confidence: 0.9,
      handoff: false,
      handoffReason: null,
      tags: ['Cần SĐT', 'mua'],
      products: productsFromItems(items),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'missing_phone', orderDraftId: updated.id },
    };
  }

  if (!rawAddress) {
    const updated = await saveDraft(draft, {
      status: 'DRAFT',
      customerName: input.conversation.customerName,
      phone,
      items,
      totalAmount: totalAmount(items),
    });
    return {
      reply: 'Dạ mình cho em xin địa chỉ để em đặt hàng giúp mình ạ. Mình gửi giúp em địa chỉ cũ có số nhà, đường, phường/xã, quận/huyện và tỉnh/thành phố nha.',
      confidence: 0.9,
      handoff: false,
      handoffReason: null,
      tags: ['Cần địa chỉ', 'mua'],
      products: productsFromItems(items),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'missing_address', orderDraftId: updated.id },
    };
  }

  if (missingAddressParts.length) {
    const updated = await saveDraft(draft, {
      status: 'ADDRESS_NEEDS_FIX',
      customerName: input.conversation.customerName,
      phone,
      rawAddress,
      addressValidation: null,
      items,
      totalAmount: totalAmount(items),
    });
    return {
      reply:
        `Dạ địa chỉ mình gửi còn thiếu ${missingAddressParts.join(' và ')} ạ. Mình gửi lại giúp em địa chỉ cũ đầy đủ có phường/xã, quận/huyện và tỉnh/thành phố nha.`,
      confidence: 0.9,
      handoff: false,
      handoffReason: null,
      tags: ['Cần địa chỉ', 'Cần sửa địa chỉ', 'mua'],
      products: productsFromItems(items),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'incomplete_address', orderDraftId: updated.id, rawAddress },
    };
  }

  if (!validation) {
    validation = withAddressParts(await validateShippingAddress(rawAddress), slots);
  }

  if (validation.status === 'INVALID') {
    if (!isIncompleteAddress(rawAddress, addressParts)) {
      const updated = await saveDraft(draft, {
        status: 'AWAITING_FINAL_CONFIRMATION',
        customerName: input.conversation.customerName,
        phone,
        rawAddress,
        normalizedAddress: null,
        addressValidation: validation,
        items,
        totalAmount: totalAmount(items),
      });
      return {
        reply: buildConfirmationReply(input.conversation.customerName, items, phone, rawAddress, validation),
        confidence: 0.9,
        handoff: false,
        handoffReason: null,
        tags: ['Chờ xác nhận đơn', 'Cần khách kiểm tra địa chỉ', 'chot'],
        products: productsFromItems(items),
        draft: { id: updated.id, status: updated.status },
        debug: { orderWorkflow: 'address_unverified_awaiting_confirmation', orderDraftId: updated.id, addressValidation: validation },
      };
    }

    const updated = await saveDraft(draft, {
      status: 'ADDRESS_NEEDS_FIX',
      customerName: input.conversation.customerName,
      phone,
      rawAddress,
      addressValidation: validation,
      items,
      totalAmount: totalAmount(items),
    });
    return {
      reply: `Dạ em chưa kiểm tra được địa chỉ này: ${rawAddress}\n\nMình gửi lại giúp em địa chỉ cũ đầy đủ có số nhà, đường, phường/xã, quận/huyện và tỉnh/thành phố nha.`,
      confidence: 0.9,
      handoff: false,
      handoffReason: null,
      tags: ['Cần sửa địa chỉ', 'mua'],
      products: productsFromItems(items),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'address_needs_fix', orderDraftId: updated.id, addressValidation: validation },
    };
  }

  if (validation.status === 'UNCHECKED' || validation.status === 'ERROR') {
    const updated = await saveDraft(draft, {
      status: 'NEEDS_ASSISTANCE',
      customerName: input.conversation.customerName,
      phone,
      rawAddress,
      addressValidation: validation,
      items,
      totalAmount: totalAmount(items),
    });
    return {
      reply: 'Dạ em đã nhận đủ thông tin đơn, nhưng hiện chưa kiểm tra được địa chỉ. Em chuyển nhân viên kiểm tra và lên đơn giúp mình cho chắc chắn ạ.',
      confidence: 0.8,
      handoff: true,
      handoffReason: 'ORDER_INTENT',
      tags: ['Cần chốt đơn', 'Cần kiểm tra địa chỉ', 'mua'],
      products: productsFromItems(items),
      draft: { id: updated.id, status: updated.status },
      debug: { orderWorkflow: 'address_check_failed', orderDraftId: updated.id, addressValidation: validation },
    };
  }

  const normalizedAddress = displayOrderAddress(rawAddress, validation.formattedAddress) || rawAddress;
  const updated = await saveDraft(draft, {
    status: 'AWAITING_FINAL_CONFIRMATION',
    customerName: input.conversation.customerName,
    phone,
    rawAddress,
    normalizedAddress,
    addressValidation: validation,
    items,
    totalAmount: totalAmount(items),
  });

  return {
    reply: buildConfirmationReply(input.conversation.customerName, items, phone, rawAddress, validation),
    confidence: 0.94,
    handoff: false,
    handoffReason: null,
    tags: ['Chờ xác nhận đơn', 'chot'],
    products: productsFromItems(items),
    draft: { id: updated.id, status: updated.status },
    debug: { orderWorkflow: 'awaiting_final_confirmation', orderDraftId: updated.id, addressValidation: validation },
  };
}

export async function findExpiredOrderDrafts(): Promise<Array<{ id: string; conversationId: string }>> {
  if (env.ORDER_FLOW_ENABLED !== 'true') return [];
  const rows = await prisma.$queryRaw<Array<{ id: string; conversation_id: string }>>`
    SELECT id, conversation_id
    FROM order_drafts
    WHERE status = 'AWAITING_FINAL_CONFIRMATION'
      AND updated_at <= now() - interval '30 minutes'
    ORDER BY updated_at ASC
    LIMIT 50
  `;
  return rows.map((row) => ({ id: row.id, conversationId: row.conversation_id }));
}

export async function confirmExpiredOrderDraft(id: string): Promise<{
  conversationId: string;
  result: OrderWorkflowResult;
} | null> {
  const rows = await prisma.$queryRaw<OrderDraftRow[]>`
    UPDATE order_drafts
    SET status = 'CONFIRMED',
        final_confirmation_text = 'AUTO_CONFIRM_30_MINUTES',
        confirmed_at = now(),
        updated_at = now()
    WHERE id = ${id}
      AND status = 'AWAITING_FINAL_CONFIRMATION'
      AND updated_at <= now() - interval '30 minutes'
    RETURNING *
  `;
  if (!rows[0]) return null;
  const draft = mapOrderDraftRow(rows[0]);
  const items = itemsFromJson(draft.items);
  return {
    conversationId: draft.conversationId,
    result: {
      reply: buildConfirmedReply(items, draft.phone, draft.normalizedAddress || draft.rawAddress),
      confidence: 1,
      handoff: false,
      handoffReason: null,
      tags: ['chot'],
      products: productsFromItems(items),
      draft: { id: draft.id, status: draft.status },
      debug: {
        orderWorkflow: 'confirmed',
        autoConfirmedAfterMinutes: 30,
        orderDraftId: draft.id,
        phone: draft.phone,
        address: draft.normalizedAddress || draft.rawAddress,
        addressValidation: draft.addressValidation,
      },
    },
  };
}
