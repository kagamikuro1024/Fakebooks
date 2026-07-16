import axios from 'axios';
import { env } from '../../config/env';

export type AddressValidationStatus = 'VALID' | 'CONFIRM' | 'INVALID' | 'UNCHECKED' | 'ERROR';

export interface AddressValidationResult {
  status: AddressValidationStatus;
  provider: 'serpapi_google_maps';
  rawAddress: string;
  formattedAddress: string | null;
  placeId: string | null;
  location: { lat: number; lng: number } | null;
  locationType: string | null;
  partialMatch: boolean;
  resultTypes: string[];
  addressParts?: {
    province?: string | null;
    district?: string | null;
    commune?: string | null;
  };
  message: string;
  raw?: unknown;
}

interface SerpApiMapsResult {
  title?: unknown;
  address?: unknown;
  place_id?: unknown;
  data_id?: unknown;
  data_cid?: unknown;
  type?: unknown;
  type_id?: unknown;
  types?: unknown;
  type_ids?: unknown;
  gps_coordinates?: {
    latitude?: unknown;
    longitude?: unknown;
  };
}

interface SerpApiMapsResponse {
  error?: unknown;
  search_metadata?: {
    status?: unknown;
  };
  local_results?: unknown;
  place_results?: unknown;
}

const ADDRESS_STOP_WORDS = new Set([
  'dia',
  'chi',
  'duong',
  'nha',
  'hem',
  'ngo',
  'phuong',
  'quan',
  'huyen',
  'tinh',
  'thanh',
  'pho',
  'viet',
  'nam',
  'vn',
]);

function blankResult(rawAddress: string, status: AddressValidationStatus, message: string, raw?: unknown): AddressValidationResult {
  return {
    status,
    provider: 'serpapi_google_maps',
    rawAddress,
    formattedAddress: null,
    placeId: null,
    location: null,
    locationType: null,
    partialMatch: false,
    resultTypes: [],
    message,
    raw,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map(asString).filter((item): item is string => Boolean(item))
    : [];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
    .replace(/\u0110/g, 'd')
    .toLowerCase();
}

function addressTokens(value: string): string[] {
  return normalizeSearchText(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !ADDRESS_STOP_WORDS.has(token));
}

function extractStreetNumber(value: string): string | null {
  const normalized = normalizeSearchText(value);
  const match = normalized.match(/(?:^|(?:\b(?:so|số|nha|nhà)\s+))(\d+[a-z]?(?:\/\d+[a-z]?)?)(?=\s|,|\.|$)/i);
  return match ? match[1].toLowerCase() : null;
}

function hasMatchingStreetNumber(rawAddress: string, formattedAddress: string): boolean {
  const rawNumber = extractStreetNumber(rawAddress);
  if (!rawNumber) return true;

  const formattedNumber = extractStreetNumber(formattedAddress);
  return formattedNumber === rawNumber;
}

function isUsableFormattedAddress(rawAddress: string, formattedAddress: string): boolean {
  if (!hasMatchingStreetNumber(rawAddress, formattedAddress)) return false;
  const tokens = addressTokens(formattedAddress);
  return tokens.length >= 3;
}

function resultMatchText(result: SerpApiMapsResult): string | null {
  const parts = [asString(result.title), asString(result.address)]
    .filter((value): value is string => Boolean(value));
  return parts.length ? Array.from(new Set(parts)).join(', ') : null;
}

function collectMapsResults(data: SerpApiMapsResponse): SerpApiMapsResult[] {
  const results: SerpApiMapsResult[] = [];
  const placeResults = data.place_results;
  if (Array.isArray(placeResults)) {
    for (const placeResult of placeResults) {
      const place = asRecord(placeResult);
      if (place) results.push(place as SerpApiMapsResult);
    }
  } else {
    const place = asRecord(placeResults);
    if (place) results.push(place as SerpApiMapsResult);
  }

  const localResults = Array.isArray(data.local_results) ? data.local_results : [];
  for (const localResult of localResults) {
    const local = asRecord(localResult);
    if (local) results.push(local as SerpApiMapsResult);
  }

  return results;
}

function mapsResultScore(rawAddress: string, result: SerpApiMapsResult, index: number): number {
  const matchText = resultMatchText(result);
  if (!matchText) return -1000;

  const rawNumber = extractStreetNumber(rawAddress);
  const numberMatches = hasMatchingStreetNumber(rawAddress, matchText);
  if (rawNumber && !numberMatches) return -100 + (index * -0.001);

  const rawTokens = addressTokens(rawAddress);
  const resultTokens = new Set(addressTokens(matchText));
  const matched = rawTokens.filter((token) => resultTokens.has(token)).length;
  const tokenScore = rawTokens.length ? matched / rawTokens.length : 0;

  return (
    tokenScore +
    (rawNumber && numberMatches ? 2 : 0) +
    (getResultLocation(result) ? 0.2 : 0) +
    (asString(result.address) ? 0.1 : 0) +
    (index * -0.001)
  );
}

function pickMapsResult(data: SerpApiMapsResponse, rawAddress: string): SerpApiMapsResult | null {
  const results = collectMapsResults(data);
  if (!results.length) return null;

  return results
    .map((result, index) => ({ result, score: mapsResultScore(rawAddress, result, index) }))
    .sort((left, right) => right.score - left.score)[0]?.result || null;
}

function getResultAddress(result: SerpApiMapsResult, rawAddress: string): string | null {
  const address = asString(result.address);
  if (address && isUsableFormattedAddress(rawAddress, address)) return address;

  const title = asString(result.title);
  if (title && isUsableFormattedAddress(rawAddress, title)) return title;

  return null;
}

function getResultPlaceId(result: SerpApiMapsResult): string | null {
  return asString(result.place_id) || asString(result.data_id) || asString(result.data_cid);
}

function getResultTypes(result: SerpApiMapsResult): string[] {
  const types = asStringArray(result.types);
  return types.length ? types : asStringArray(result.type_ids);
}

function getResultLocation(result: SerpApiMapsResult): { lat: number; lng: number } | null {
  const lat = asNumber(result.gps_coordinates?.latitude);
  const lng = asNumber(result.gps_coordinates?.longitude);
  return lat == null || lng == null ? null : { lat, lng };
}

function hasStrongAddressMatch(rawAddress: string, formattedAddress: string): boolean {
  const rawTokens = addressTokens(rawAddress);
  if (rawTokens.length < 3) return false;

  const formattedTokens = new Set(addressTokens(formattedAddress));
  const matched = rawTokens.filter((token) => formattedTokens.has(token)).length;
  return matched >= Math.min(4, rawTokens.length) || matched / rawTokens.length >= 0.6;
}

function classifyMapsResult(rawAddress: string, result: SerpApiMapsResult, formattedAddress: string | null, location: { lat: number; lng: number } | null): AddressValidationStatus {
  const matchText = resultMatchText(result);
  if (!formattedAddress || !matchText) return 'INVALID';
  if (!hasMatchingStreetNumber(rawAddress, matchText)) return 'INVALID';
  if (!location) return 'CONFIRM';

  return hasStrongAddressMatch(rawAddress, matchText) ? 'VALID' : 'CONFIRM';
}

export async function validateShippingAddress(rawAddress: string): Promise<AddressValidationResult> {
  const address = rawAddress.trim();
  if (!address) {
    return blankResult(rawAddress, 'INVALID', 'Thiếu địa chỉ giao hàng.');
  }

  if (!env.SERPAPI_API_KEY) {
    return blankResult(address, 'UNCHECKED', 'Thiếu cấu hình kiểm tra địa chỉ nên chưa xác minh được địa chỉ.');
  }

  try {
    const response = await axios.get<SerpApiMapsResponse>('https://serpapi.com/search.json', {
      timeout: env.SERPAPI_MAPS_TIMEOUT_MS,
      params: {
        engine: 'google_maps',
        q: address,
        api_key: env.SERPAPI_API_KEY,
      },
    });

    const apiError = asString(response.data?.error);
    if (apiError) {
      return blankResult(address, 'ERROR', 'Dịch vụ kiểm tra địa chỉ báo lỗi.', response.data);
    }

    const metadataStatus = asString(response.data?.search_metadata?.status);
    if (metadataStatus && metadataStatus !== 'Success') {
      return blankResult(address, 'ERROR', `Dịch vụ kiểm tra địa chỉ trả về trạng thái ${metadataStatus}.`, response.data);
    }

    const first = pickMapsResult(response.data, address);

    if (!first) {
      return blankResult(address, 'INVALID', 'Chưa tìm thấy địa chỉ này.', response.data);
    }

    const formattedAddress = getResultAddress(first, address);
    const location = getResultLocation(first);
    const resultStatus = classifyMapsResult(address, first, formattedAddress, location);

    if (resultStatus === 'INVALID') {
      return {
        ...blankResult(
          address,
          'INVALID',
          'Chưa tìm thấy địa chỉ khớp đúng số nhà. Mình cần khách gửi lại địa chỉ đầy đủ hơn.',
          first
        ),
        raw: first,
      };
    }

    const locationType = asString(first.type_id) || asString(first.type);

    return {
      status: resultStatus,
      provider: 'serpapi_google_maps',
      rawAddress: address,
      formattedAddress,
      placeId: getResultPlaceId(first),
      location,
      locationType: locationType || null,
      partialMatch: resultStatus === 'CONFIRM',
      resultTypes: getResultTypes(first),
      message:
        resultStatus === 'VALID'
          ? 'Địa chỉ kiểm tra được khớp với thông tin khách gửi.'
          : 'Có gợi ý địa chỉ, cần khách xác nhận lại trước khi lên đơn.',
      raw: first,
    };
  } catch (error: any) {
    return blankResult(address, 'ERROR', 'Không gọi được dịch vụ kiểm tra địa chỉ.', { message: error.message });
  }
}
