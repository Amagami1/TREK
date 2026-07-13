import type {
  CoordinateSystem,
  GeoPoint,
  MapsAutocompleteResult,
  MapsPlaceDetailsResult,
  MapsReverseResult,
  MapsSearchResult,
} from '@trek/shared';
import { INTERNAL_COORDINATE_SYSTEM, convertCoordinates } from '@trek/shared';

export interface MapSearchInput {
  userId: number;
  query: string;
  language?: string;
  locationBias?: GeoPoint & { radius?: number };
}

export interface MapAutocompleteInput {
  userId: number;
  input: string;
  language?: string;
  locationBias?: { low: GeoPoint; high: GeoPoint };
}

export interface MapDetailsInput {
  userId: number;
  placeId: string;
  language?: string;
  expanded?: boolean;
  refresh?: boolean;
}

export interface MapReverseInput {
  point: GeoPoint;
  language?: string;
}

/**
 * Provider contract for search and geocoding.
 *
 * Every coordinate crossing this interface is WGS-84. A provider with a
 * different native system converts only at its HTTP boundary, keeping stored
 * TREK places independent from whichever provider produced them.
 */
export interface MapProvider {
  readonly id: string;
  readonly nativeCoordinateSystem: CoordinateSystem;
  search(input: MapSearchInput): Promise<MapsSearchResult>;
  autocomplete(input: MapAutocompleteInput): Promise<MapsAutocompleteResult>;
  details(input: MapDetailsInput): Promise<MapsPlaceDetailsResult>;
  reverse(input: MapReverseInput): Promise<MapsReverseResult>;
}

export function toProviderCoordinates(point: GeoPoint, provider: Pick<MapProvider, 'nativeCoordinateSystem'>): GeoPoint {
  return convertCoordinates(point, INTERNAL_COORDINATE_SYSTEM, provider.nativeCoordinateSystem);
}

export function toInternalCoordinates(point: GeoPoint, provider: Pick<MapProvider, 'nativeCoordinateSystem'>): GeoPoint {
  return convertCoordinates(point, provider.nativeCoordinateSystem, INTERNAL_COORDINATE_SYSTEM);
}

export function normalizeProviderPlace<T extends Record<string, unknown>>(
  place: T,
  provider: Pick<MapProvider, 'nativeCoordinateSystem'>,
): T {
  const lat = place.lat;
  const lng = place.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return place;
  }
  const internal = toInternalCoordinates({ lat, lng }, provider);
  return { ...place, lat: internal.lat, lng: internal.lng };
}
