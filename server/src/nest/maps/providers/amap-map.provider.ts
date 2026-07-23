import type {
  MapAutocompleteInput,
  MapDetailsInput,
  MapProvider,
  MapReverseInput,
  MapSearchInput,
} from './map-provider';
import { toInternalCoordinates, toProviderCoordinates } from './map-provider';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';

const AMAP_API_ORIGIN = 'https://restapi.amap.com';
const AMAP_PLACE_ID_PREFIX = 'amap:';
const AMAP_REQUEST_TIMEOUT_MS = 10_000;

const AMAP_QUOTA_INFOCODES = new Set([
  '10003',
  '10004',
  '10010',
  '10014',
  '10015',
  '10019',
  '10020',
  '10021',
  '10029',
  '10044',
  '10045',
  '40000',
  '40003',
]);

const AMAP_CONFIGURATION_INFOCODES = new Set([
  '10001',
  '10002',
  '10005',
  '10006',
  '10007',
  '10009',
  '10012',
  '10013',
  '10041',
  '40002',
]);

const AMAP_REQUEST_INFOCODES = new Set(['20000', '20001', '20002', '20012']);

interface AmapEnvelope {
  status?: unknown;
  info?: unknown;
  infocode?: unknown;
}

interface AmapBusiness {
  tel?: unknown;
  rating?: unknown;
  cost?: unknown;
  opentime_today?: unknown;
  opentime_week?: unknown;
  tag?: unknown;
}

interface AmapLegacyBusiness {
  rating?: unknown;
  cost?: unknown;
  opentime2?: unknown;
  open_time?: unknown;
}

interface AmapPhoto {
  title?: unknown;
  url?: unknown;
}

interface AmapPoi {
  id?: unknown;
  name?: unknown;
  location?: unknown;
  type?: unknown;
  typecode?: unknown;
  pname?: unknown;
  cityname?: unknown;
  adname?: unknown;
  address?: unknown;
  tel?: unknown;
  business?: AmapBusiness;
  biz_ext?: AmapLegacyBusiness;
  photos?: AmapPhoto[];
}

interface AmapPlaceResponse extends AmapEnvelope {
  pois?: AmapPoi[];
}

interface AmapTip {
  id?: unknown;
  name?: unknown;
  district?: unknown;
  address?: unknown;
  location?: unknown;
}

interface AmapInputTipsResponse extends AmapEnvelope {
  tips?: AmapTip[];
}

interface AmapReverseResponse extends AmapEnvelope {
  regeocode?: {
    formatted_address?: unknown;
    pois?: AmapPoi[];
    addressComponent?: {
      building?: { name?: unknown };
      neighborhood?: { name?: unknown };
      streetNumber?: { street?: unknown };
    };
  };
}

type AmapPlace = Record<string, unknown>;

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value)) return '';
  return value
    .map((item) => asText(item))
    .filter(Boolean)
    .join(', ');
}

function asNumber(value: unknown): number | null {
  const text = asText(value);
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function joinAddressParts(...parts: unknown[]): string {
  const unique = new Set(parts.map(asText).filter(Boolean));
  return [...unique].join('');
}

function parseAmapLocation(location: unknown): { lat: number; lng: number } | null {
  const [lngText, latText] = asText(location).split(',');
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function formatAmapPoint(point: { lat: number; lng: number }): string {
  return `${point.lng.toFixed(6)},${point.lat.toFixed(6)}`;
}

function amapLanguage(language: string | undefined): 'zh' | 'en' {
  return language?.trim().toLowerCase().startsWith('en') ? 'en' : 'zh';
}

function amapErrorStatus(infocode: string): number {
  if (AMAP_QUOTA_INFOCODES.has(infocode)) return 429;
  if (AMAP_CONFIGURATION_INFOCODES.has(infocode)) return 503;
  if (AMAP_REQUEST_INFOCODES.has(infocode)) return 400;
  return 502;
}

function amapError(message: string, status: number, infocode?: string): Error & { status: number; infocode?: string } {
  return Object.assign(new Error(message), { status, infocode });
}

function isInsufficientPrivileges(error: unknown): boolean {
  return (error as { infocode?: string } | null)?.infocode === '10012';
}

function rawAmapPlaceId(placeId: string): string {
  const normalized = placeId.startsWith(AMAP_PLACE_ID_PREFIX) ? placeId.slice(AMAP_PLACE_ID_PREFIX.length) : placeId;
  if (!normalized.trim()) throw amapError('AMap place ID is required', 400);
  return normalized.trim();
}

function prefixedAmapPlaceId(placeId: unknown): string | null {
  const raw = asText(placeId);
  return raw ? `${AMAP_PLACE_ID_PREFIX}${raw}` : null;
}

function centerOfBias(input: MapAutocompleteInput['locationBias']): { lat: number; lng: number } | null {
  if (!input) return null;
  return {
    lat: (input.low.lat + input.high.lat) / 2,
    lng: (input.low.lng + input.high.lng) / 2,
  };
}

/**
 * AMap Web Service API adapter.
 *
 * AMap speaks GCJ-02. Every request coordinate is converted at the HTTP
 * boundary and every returned POI is immediately normalized back to TREK's
 * canonical WGS-84 model.
 */
@Injectable()
export class AmapMapProvider implements MapProvider {
  readonly id = 'amap';
  readonly nativeCoordinateSystem = 'gcj02' as const;

  private get key(): string {
    const key = process.env.AMAP_WEB_SERVICE_KEY?.trim();
    if (!key) {
      throw new ServiceUnavailableException('AMAP_WEB_SERVICE_KEY is not configured for the AMap provider');
    }
    return key;
  }

  private async request<T extends AmapEnvelope>(pathname: string, parameters: Record<string, string>): Promise<T> {
    const url = new URL(pathname, AMAP_API_ORIGIN);
    url.search = new URLSearchParams({
      ...parameters,
      key: this.key,
      output: 'json',
    }).toString();

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(AMAP_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw amapError('AMap Web Service API is unreachable', 502);
    }

    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      throw amapError('AMap Web Service API returned an invalid response', 502);
    }

    if (!response.ok) {
      throw amapError(`AMap Web Service API returned HTTP ${response.status}`, response.status);
    }

    const status = asText(data.status);
    const infocode = asText(data.infocode);
    if (status !== '1' || (infocode && infocode !== '10000')) {
      const info = asText(data.info) || 'unknown error';
      throw amapError(
        `AMap Web Service API error ${infocode || 'unknown'}: ${info}`,
        amapErrorStatus(infocode),
        infocode,
      );
    }

    return data;
  }

  private async requestPoiWithLegacyFallback<T extends AmapEnvelope>(
    primary: { pathname: string; parameters: Record<string, string> },
    legacy: { pathname: string; parameters: Record<string, string> },
  ): Promise<T> {
    try {
      return await this.request<T>(primary.pathname, primary.parameters);
    } catch (error) {
      if (!isInsufficientPrivileges(error)) throw error;
      return this.request<T>(legacy.pathname, legacy.parameters);
    }
  }

  private mapPoi(poi: AmapPoi, details = false): AmapPlace {
    const providerPoint = parseAmapLocation(poi.location);
    const point = providerPoint ? toInternalCoordinates(providerPoint, this) : null;
    const id = prefixedAmapPlaceId(poi.id);
    const type = asText(poi.type);
    const business = poi.business ?? {};
    const legacyBusiness = poi.biz_ext ?? {};
    const openingHours =
      asText(business.opentime_week) || asText(legacyBusiness.opentime2) || asText(legacyBusiness.open_time);
    const photos = Array.isArray(poi.photos)
      ? poi.photos
          .map((photo) => ({
            title: asText(photo.title) || null,
            url: asText(photo.url) || null,
          }))
          .filter((photo) => photo.url)
      : [];

    return {
      provider: this.id,
      provider_place_id: id,
      amap_place_id: id,
      name: asText(poi.name),
      address: joinAddressParts(poi.pname, poi.cityname, poi.adname, poi.address),
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
      rating: asNumber(business.rating) ?? asNumber(legacyBusiness.rating),
      website: null,
      phone: asText(business.tel) || asText(poi.tel) || null,
      types: type
        ? type
            .split(';')
            .map((item) => item.trim())
            .filter(Boolean)
        : [],
      typecode: asText(poi.typecode) || null,
      source: this.id,
      ...(details
        ? {
            opening_hours: openingHours ? [openingHours] : null,
            open_now: null,
            summary: asText(business.tag) || null,
            reviews: [],
            photos,
            cached_at: Date.now(),
          }
        : {}),
    };
  }

  async search(input: MapSearchInput) {
    const primaryParams: Record<string, string> = {
      keywords: input.query.trim(),
      page_size: '20',
      page_num: '1',
      show_fields: 'business',
      langCode: amapLanguage(input.language),
    };
    const legacyParams: Record<string, string> = {
      keywords: input.query.trim(),
      offset: '20',
      page: '1',
      extensions: 'all',
    };

    let primaryPathname = '/v5/place/text';
    let legacyPathname = '/v3/place/text';
    if (input.locationBias) {
      primaryPathname = '/v5/place/around';
      legacyPathname = '/v3/place/around';
      const location = formatAmapPoint(toProviderCoordinates(input.locationBias, this));
      const radius = String(Math.min(50_000, Math.max(0, Math.round(input.locationBias.radius ?? 50_000))));
      primaryParams.location = location;
      primaryParams.radius = radius;
      legacyParams.location = location;
      legacyParams.radius = radius;
    }

    const data = await this.requestPoiWithLegacyFallback<AmapPlaceResponse>(
      { pathname: primaryPathname, parameters: primaryParams },
      { pathname: legacyPathname, parameters: legacyParams },
    );
    return {
      places: (data.pois ?? []).map((poi) => this.mapPoi(poi)),
      source: this.id,
    };
  }

  async autocomplete(input: MapAutocompleteInput) {
    const params: Record<string, string> = {
      keywords: input.input.trim(),
      datatype: 'poi',
    };
    const center = centerOfBias(input.locationBias);
    if (center) params.location = formatAmapPoint(toProviderCoordinates(center, this));

    const data = await this.request<AmapInputTipsResponse>('/v3/assistant/inputtips', params);
    const suggestions = (data.tips ?? [])
      .map((tip) => ({
        placeId: prefixedAmapPlaceId(tip.id),
        mainText: asText(tip.name),
        secondaryText: joinAddressParts(tip.district, tip.address),
      }))
      .filter((tip): tip is { placeId: string; mainText: string; secondaryText: string } =>
        Boolean(tip.placeId && tip.mainText),
      )
      .slice(0, 5);

    return { suggestions, source: this.id };
  }

  async details(input: MapDetailsInput) {
    const id = rawAmapPlaceId(input.placeId);
    const data = await this.requestPoiWithLegacyFallback<AmapPlaceResponse>(
      {
        pathname: '/v5/place/detail',
        parameters: {
          id,
          show_fields: 'business,navi,photos',
          langCode: amapLanguage(input.language),
        },
      },
      {
        pathname: '/v3/place/detail',
        parameters: {
          id,
          extensions: 'all',
        },
      },
    );
    return { place: data.pois?.[0] ? this.mapPoi(data.pois[0], true) : null };
  }

  async reverse(input: MapReverseInput) {
    const providerPoint = toProviderCoordinates(input.point, this);
    const data = await this.request<AmapReverseResponse>('/v3/geocode/regeo', {
      location: formatAmapPoint(providerPoint),
      extensions: 'all',
      radius: '1000',
    });
    const regeocode = data.regeocode;
    const component = regeocode?.addressComponent;
    const name =
      asText(regeocode?.pois?.[0]?.name) ||
      asText(component?.building?.name) ||
      asText(component?.neighborhood?.name) ||
      asText(component?.streetNumber?.street) ||
      null;

    return {
      name,
      address: asText(regeocode?.formatted_address) || null,
    };
  }
}
