import { formatPosShippingAddress, PosGeoNames, resolvePosGeoIds } from '../pancake/pancake-pos.client';

export type AddressValidationStatus = 'VALID' | 'CONFIRM' | 'INVALID' | 'UNCHECKED' | 'ERROR';

export interface AddressValidationResult {
  status: AddressValidationStatus;
  provider: 'serpapi_google_maps' | 'pancake_pos_geo';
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
  geoIds?: {
    province_id?: string;
    district_id?: string;
    commune_id?: string;
    country_code: '84';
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
    provider: 'pancake_pos_geo',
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

export async function validateShippingAddress(
  rawAddress: string,
  addressParts: PosGeoNames = {}
): Promise<AddressValidationResult> {
  const address = rawAddress.trim();
  if (!address) return blankResult(rawAddress, 'INVALID', 'Thiếu địa chỉ giao hàng.');

  try {
    const geoIds = await resolvePosGeoIds(addressParts);
    const valid = Boolean(geoIds.province_id && geoIds.commune_id);
    return {
      status: valid ? 'VALID' : 'INVALID',
      provider: 'pancake_pos_geo',
      rawAddress: address,
      formattedAddress: formatPosShippingAddress(address, addressParts),
      placeId: null,
      location: null,
      locationType: null,
      partialMatch: false,
      resultTypes: [],
      addressParts,
      geoIds,
      message: valid
        ? 'Phường/xã và tỉnh/thành phố khớp danh mục Pancake POS.'
        : 'Phường/xã hoặc tỉnh/thành phố không khớp danh mục Pancake POS.',
    };
  } catch (error: any) {
    return blankResult(address, 'ERROR', 'Không gọi được danh mục địa chỉ Pancake POS.', { message: error.message });
  }
}
