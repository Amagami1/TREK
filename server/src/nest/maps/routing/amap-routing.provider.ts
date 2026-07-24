import type { RoutingProvider } from './routing-provider';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { GeoPoint, MapsRouteLeg, MapsRouteRequest, MapsRouteResult, RouteProfile } from '@trek/shared';
import { convertCoordinates, INTERNAL_COORDINATE_SYSTEM } from '@trek/shared';

const AMAP_API_ORIGIN = 'https://restapi.amap.com';
const AMAP_REQUEST_TIMEOUT_MS = 12_000;
const AMAP_ROUTE_CACHE_MAX = 500;
const AMAP_DYNAMIC_CACHE_TTL_MS = 10 * 60 * 1_000;
const AMAP_STATIC_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;
const AMAP_CITY_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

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
  errcode?: unknown;
  errmsg?: unknown;
}

interface AmapRouteResponse extends AmapEnvelope {
  route?: {
    paths?: AmapPath[];
    transits?: AmapTransit[];
  };
  data?: {
    paths?: AmapPath[];
  };
}

interface AmapPath {
  distance?: unknown;
  duration?: unknown;
  cost?: { duration?: unknown };
  steps?: AmapStep[];
}

interface AmapStep {
  polyline?: unknown;
}

interface AmapTransit {
  distance?: unknown;
  duration?: unknown;
  cost?: { duration?: unknown };
  segments?: Array<{
    walking?: {
      steps?: AmapStep[];
    };
    bus?: {
      buslines?: Array<{ polyline?: unknown }>;
    };
    railway?: { polyline?: unknown };
    taxi?: { polyline?: unknown };
  }>;
}

interface AmapReverseResponse extends AmapEnvelope {
  regeocode?: {
    addressComponent?: {
      citycode?: unknown;
    };
  };
}

interface CachedValue<T> {
  expiresAt: number;
  value: Promise<T>;
}

interface AmapRouteLegResult {
  coordinates: [number, number][];
  leg: MapsRouteLeg;
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function asNumber(value: unknown): number {
  const parsed = Number(asText(value));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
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

function formatPoint(point: GeoPoint): string {
  return `${point.lng.toFixed(6)},${point.lat.toFixed(6)}`;
}

function toAmapPoint(point: GeoPoint): GeoPoint {
  return convertCoordinates(point, INTERNAL_COORDINATE_SYSTEM, 'gcj02');
}

function toInternalPoint(point: GeoPoint): GeoPoint {
  return convertCoordinates(point, 'gcj02', INTERNAL_COORDINATE_SYSTEM);
}

function polylineText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return asText((value as { polyline?: unknown }).polyline);
  }
  return '';
}

function appendProviderPolyline(output: [number, number][], value: unknown): void {
  const text = polylineText(value);
  if (!text) return;
  for (const token of text.split(';')) {
    const [lngText, latText] = token.split(',');
    const providerPoint = { lat: Number(latText), lng: Number(lngText) };
    if (!Number.isFinite(providerPoint.lat) || !Number.isFinite(providerPoint.lng)) continue;
    const point = toInternalPoint(providerPoint);
    const tuple: [number, number] = [point.lat, point.lng];
    const previous = output[output.length - 1];
    if (!previous || Math.abs(previous[0] - tuple[0]) > 1e-8 || Math.abs(previous[1] - tuple[1]) > 1e-8) {
      output.push(tuple);
    }
  }
}

function appendCoordinates(output: [number, number][], coordinates: [number, number][]): void {
  for (const point of coordinates) {
    const previous = output[output.length - 1];
    if (!previous || Math.abs(previous[0] - point[0]) > 1e-8 || Math.abs(previous[1] - point[1]) > 1e-8) {
      output.push(point);
    }
  }
}

function cacheKey(profile: RouteProfile, from: GeoPoint, to: GeoPoint): string {
  return `${profile}:${from.lat.toFixed(6)},${from.lng.toFixed(6)}>${to.lat.toFixed(6)},${to.lng.toFixed(6)}`;
}

@Injectable()
export class AmapRoutingProvider implements RoutingProvider {
  readonly id = 'amap';
  private readonly routeCache = new Map<string, CachedValue<AmapRouteLegResult>>();
  private readonly cityCache = new Map<string, CachedValue<string>>();

  private get key(): string {
    const key = process.env.AMAP_WEB_SERVICE_KEY?.trim();
    if (!key) {
      throw new ServiceUnavailableException('AMAP_WEB_SERVICE_KEY is not configured for AMap routing');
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
      throw amapError('AMap routing service is unreachable', 502);
    }

    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      throw amapError('AMap routing service returned an invalid response', 502);
    }

    if (!response.ok) {
      throw amapError(`AMap routing service returned HTTP ${response.status}`, response.status);
    }

    const legacyErrcode = asText(data.errcode);
    const modernStatus = asText(data.status);
    const infocode = asText(data.infocode);
    const success = legacyErrcode === '0' || (modernStatus === '1' && (!infocode || infocode === '10000'));
    if (!success) {
      const info = asText(data.info) || asText(data.errmsg) || 'unknown error';
      throw amapError(
        `AMap routing error ${infocode || legacyErrcode || 'unknown'}: ${info}`,
        amapErrorStatus(infocode),
        infocode,
      );
    }
    return data;
  }

  private async requestWithLegacyFallback<T extends AmapEnvelope>(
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

  private remember<T>(
    cache: Map<string, CachedValue<T>>,
    key: string,
    ttl: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) return cached.value;
    if (cached) cache.delete(key);

    const value = load().catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, { expiresAt: now + ttl, value });
    while (cache.size > AMAP_ROUTE_CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return value;
  }

  private cityCode(point: GeoPoint): Promise<string> {
    const providerPoint = toAmapPoint(point);
    const key = `${providerPoint.lat.toFixed(4)},${providerPoint.lng.toFixed(4)}`;
    return this.remember(this.cityCache, key, AMAP_CITY_CACHE_TTL_MS, async () => {
      const data = await this.request<AmapReverseResponse>('/v3/geocode/regeo', {
        location: formatPoint(providerPoint),
        extensions: 'base',
      });
      const citycode = asText(data.regeocode?.addressComponent?.citycode);
      if (!citycode) throw amapError('AMap could not resolve a city code for transit routing', 422);
      return citycode;
    });
  }

  private routeParameters(
    profile: RouteProfile,
    from: GeoPoint,
    to: GeoPoint,
    cities: string[],
  ): {
    primary: { pathname: string; parameters: Record<string, string> };
    legacy: { pathname: string; parameters: Record<string, string> };
  } {
    const common = {
      origin: formatPoint(toAmapPoint(from)),
      destination: formatPoint(toAmapPoint(to)),
    };
    if (profile === 'driving') {
      return {
        primary: {
          pathname: '/v5/direction/driving',
          parameters: { ...common, strategy: '32', show_fields: 'cost,polyline' },
        },
        legacy: {
          pathname: '/v3/direction/driving',
          parameters: { ...common, strategy: '0', extensions: 'base' },
        },
      };
    }
    if (profile === 'walking') {
      return {
        primary: {
          pathname: '/v5/direction/walking',
          parameters: { ...common, show_fields: 'cost,polyline' },
        },
        legacy: { pathname: '/v3/direction/walking', parameters: common },
      };
    }
    if (profile === 'cycling') {
      return {
        primary: {
          pathname: '/v5/direction/bicycling',
          parameters: { ...common, show_fields: 'cost,polyline' },
        },
        legacy: { pathname: '/v4/direction/bicycling', parameters: common },
      };
    }
    return {
      primary: {
        pathname: '/v5/direction/transit/integrated',
        parameters: {
          ...common,
          city1: cities[0],
          city2: cities[1],
          strategy: '0',
          show_fields: 'cost,polyline',
        },
      },
      legacy: {
        pathname: '/v3/direction/transit/integrated',
        parameters: {
          ...common,
          city: cities[0],
          cityd: cities[1],
          strategy: '0',
          extensions: 'all',
        },
      },
    };
  }

  private routeGeometry(
    data: AmapRouteResponse,
    profile: RouteProfile,
  ): {
    coordinates: [number, number][];
    distance: number;
    duration: number;
  } {
    const coordinates: [number, number][] = [];
    if (profile === 'transit') {
      const transit = data.route?.transits?.[0];
      for (const segment of transit?.segments ?? []) {
        for (const step of segment.walking?.steps ?? []) appendProviderPolyline(coordinates, step.polyline);
        for (const busline of segment.bus?.buslines ?? []) appendProviderPolyline(coordinates, busline.polyline);
        appendProviderPolyline(coordinates, segment.railway?.polyline);
        appendProviderPolyline(coordinates, segment.taxi?.polyline);
      }
      return {
        coordinates,
        distance: asNumber(transit?.distance),
        duration: asNumber(transit?.cost?.duration ?? transit?.duration),
      };
    }

    const path = data.route?.paths?.[0] ?? data.data?.paths?.[0];
    for (const step of path?.steps ?? []) appendProviderPolyline(coordinates, step.polyline);
    return {
      coordinates,
      distance: asNumber(path?.distance),
      duration: asNumber(path?.cost?.duration ?? path?.duration),
    };
  }

  private routeLeg(profile: RouteProfile, from: GeoPoint, to: GeoPoint): Promise<AmapRouteLegResult> {
    const key = cacheKey(profile, from, to);
    const ttl = profile === 'driving' || profile === 'transit' ? AMAP_DYNAMIC_CACHE_TTL_MS : AMAP_STATIC_CACHE_TTL_MS;
    return this.remember(this.routeCache, key, ttl, async () => {
      const cities = profile === 'transit' ? await Promise.all([this.cityCode(from), this.cityCode(to)]) : [];
      const request = this.routeParameters(profile, from, to, cities);
      const data = await this.requestWithLegacyFallback<AmapRouteResponse>(request.primary, request.legacy);
      const route = this.routeGeometry(data, profile);
      const coordinates =
        route.coordinates.length >= 2
          ? route.coordinates
          : [[from.lat, from.lng] as [number, number], [to.lat, to.lng] as [number, number]];
      return {
        coordinates,
        leg: {
          from: [from.lat, from.lng],
          to: [to.lat, to.lng],
          distance: route.distance,
          duration: route.duration,
        },
      };
    });
  }

  async route(input: MapsRouteRequest): Promise<MapsRouteResult> {
    const jobs = input.waypoints
      .slice(0, -1)
      .map((from, index) => this.routeLeg(input.profile, from, input.waypoints[index + 1]));
    const resolved = await Promise.all(jobs);
    const coordinates: [number, number][] = [];
    for (const result of resolved) appendCoordinates(coordinates, result.coordinates);
    return {
      coordinates,
      distance: resolved.reduce((total, result) => total + result.leg.distance, 0),
      duration: resolved.reduce((total, result) => total + result.leg.duration, 0),
      legs: resolved.map((result) => result.leg),
      source: this.id,
    };
  }
}
