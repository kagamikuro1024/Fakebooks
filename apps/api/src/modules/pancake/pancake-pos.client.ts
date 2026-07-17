import axios from 'axios';
import { env } from '../../config/env';

const POS_BASE = 'https://pos.pages.fm/api/v1';

function requirePosConfig(): { apiKey: string; shopId: string } {
  if (!env.PANCAKE_POS_API_KEY || !env.PANCAKE_POS_SHOP_ID) {
    throw new Error('Thiếu PANCAKE_POS_API_KEY hoặc PANCAKE_POS_SHOP_ID.');
  }
  return { apiKey: env.PANCAKE_POS_API_KEY, shopId: env.PANCAKE_POS_SHOP_ID };
}

function posUrl(path: string, apiKey: string, params: Record<string, string | number | boolean | undefined> = {}) {
  const query = new URLSearchParams({ api_key: apiKey });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return `${POS_BASE}${path}?${query.toString()}`;
}

export async function listPosInventory(options: { search?: string; pageNumber?: number; pageSize?: number } = {}) {
  const { apiKey, shopId } = requirePosConfig();
  const response = await axios.get(posUrl(`/shops/${encodeURIComponent(shopId)}/products/variations`, apiKey, {
    search: options.search,
    page_number: options.pageNumber,
    page_size: options.pageSize,
  }), { timeout: 20000 });
  return response.data;
}

export interface PosOrderInput {
  bill_full_name: string;
  bill_phone_number: string;
  conversation_id?: string;
  page_id?: string;
  items: Array<{
    quantity: number;
    variation_id: string;
    product_id: string;
    variation_info?: Record<string, unknown>;
    discount_each_product?: number;
    is_bonus_product?: boolean;
    is_discount_percent?: boolean;
    is_wholesale?: boolean;
    one_time_product?: boolean;
  }>;
  shipping_address: {
    address: string;
    full_address?: string;
    full_name: string;
    phone_number: string;
    province_id?: string;
    district_id?: string;
    commune_id?: string;
    post_code?: string | null;
    country_code?: string | null;
  };
  note?: string;
  shipping_fee?: number;
  is_free_shipping?: boolean;
  warehouse_id?: string;
  custom_id?: string;
  [key: string]: unknown;
}

interface PosGeoItem {
  id: string;
  name: string;
  is_new?: boolean;
}

export interface PosGeoNames {
  province?: string | null;
  district?: string | null;
  commune?: string | null;
}

function normalizeGeoName(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:(?:thanh pho|tp|tinh|quan|huyen|thi xa|phuong|xa|thi tran)\s+)+/, '');
  return ['hcm', 'tphcm'].includes(normalized.replace(/\s/g, '')) ? 'ho chi minh' : normalized;
}

function findGeo(items: PosGeoItem[], name?: string | null): PosGeoItem | undefined {
  const wanted = name ? normalizeGeoName(name) : '';
  if (!wanted) return undefined;
  const exact = items.filter((item) => normalizeGeoName(item.name) === wanted);
  return exact.find((candidate) => !candidate.is_new && !candidate.id.startsWith('84_')) || exact[0];
}

export async function resolvePosGeoIds(names: PosGeoNames): Promise<{
  province_id?: string;
  district_id?: string;
  commune_id?: string;
  country_code: '84';
}> {
  const provinces: PosGeoItem[] = (await axios.get(`${POS_BASE}/geo/provinces`, {
    params: { country_code: '84', all: true },
    timeout: 20000,
  })).data?.data || [];
  const provinceName = normalizeGeoName(names.province || '');
  const newProvince = provinces.find((item) =>
    (item.is_new || item.id.startsWith('84_')) && normalizeGeoName(item.name) === provinceName
  );
  if (newProvince && names.commune) {
    const communes = (await axios.get(`${POS_BASE}/geo/communes`, {
      params: { province_id: newProvince.id },
      timeout: 20000,
    })).data?.data || [];
    const commune = findGeo(communes, names.commune);
    if (commune) return { province_id: newProvince.id, commune_id: commune.id, country_code: '84' };
  }

  const province = findGeo(provinces, names.province);
  if (!province) return { country_code: '84' };
  const districts = (await axios.get(`${POS_BASE}/geo/districts`, {
    params: { province_id: province.id },
    timeout: 20000,
  })).data?.data || [];
  const district = findGeo(districts, names.district);
  if (!district) return { province_id: province.id, country_code: '84' };

  const communes = (await axios.get(`${POS_BASE}/geo/communes`, {
    params: { province_id: province.id, district_id: district.id },
    timeout: 20000,
  })).data?.data || [];
  const commune = findGeo(communes, names.commune);
  return {
    province_id: province.id,
    district_id: district.id,
    ...(commune && { commune_id: commune.id }),
    country_code: '84',
  };
}

export async function createPosOrder(input: PosOrderInput) {
  const { apiKey, shopId } = requirePosConfig();
  if (!input.items?.length) throw new Error('Đơn hàng phải có ít nhất một sản phẩm.');
  const response = await axios.post(
    posUrl(`/shops/${encodeURIComponent(shopId)}/orders`, apiKey),
    { ...input, shop_id: Number(shopId) },
    { headers: { 'Content-Type': 'application/json' }, timeout: 30000 }
  );
  return response.data;
}

export async function listPosOrders(options: { pageNumber?: number; pageSize?: number; search?: string } = {}) {
  const { apiKey, shopId } = requirePosConfig();
  const response = await axios.get(posUrl(`/shops/${encodeURIComponent(shopId)}/orders`, apiKey, {
    page_number: options.pageNumber,
    page_size: options.pageSize,
    search: options.search,
  }), { timeout: 20000 });
  return response.data;
}

export async function getPosOrder(orderId: string) {
  const { apiKey, shopId } = requirePosConfig();
  const response = await axios.get(
    posUrl(`/shops/${encodeURIComponent(shopId)}/orders/${encodeURIComponent(orderId)}`, apiKey),
    { timeout: 20000 }
  );
  return response.data;
}

export async function cancelPosOrder(orderId: string) {
  const { apiKey, shopId } = requirePosConfig();
  const response = await axios.put(
    posUrl(`/shops/${encodeURIComponent(shopId)}/orders/${encodeURIComponent(orderId)}`, apiKey),
    { status: 6 },
    { headers: { 'Content-Type': 'application/json' }, timeout: 30000 }
  );
  return response.data;
}
