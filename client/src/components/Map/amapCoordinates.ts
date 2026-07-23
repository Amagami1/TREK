import { gcj02ToWgs84, wgs84ToGcj02, type GeoPoint } from '@trek/shared';

export type LatLngTuple = [number, number];
export type AmapPosition = [number, number];

export interface AmapLngLatLike {
  getLat: () => number;
  getLng: () => number;
}

export interface AmapBoundsLike {
  getSouthWest: () => AmapLngLatLike;
  getNorthEast: () => AmapLngLatLike;
}

/** TREK [lat,lng] WGS-84 tuple → AMap [lng,lat] GCJ-02 position. */
export function toAmapPosition([lat, lng]: LatLngTuple): AmapPosition {
  const converted = wgs84ToGcj02({ lat, lng });
  return [converted.lng, converted.lat];
}

/** AMap GCJ-02 coordinate → TREK's canonical WGS-84 point. */
export function fromAmapLngLat(value: AmapLngLatLike): GeoPoint {
  return gcj02ToWgs84({ lat: value.getLat(), lng: value.getLng() });
}

export function toAmapPath(path: LatLngTuple[]): AmapPosition[] {
  return path.map(toAmapPosition);
}

/** Convert an AMap viewport back to a provider-neutral WGS-84 bbox. */
export function fromAmapBounds(bounds: AmapBoundsLike): {
  south: number;
  west: number;
  north: number;
  east: number;
} {
  const southWest = fromAmapLngLat(bounds.getSouthWest());
  const northEast = fromAmapLngLat(bounds.getNorthEast());
  return {
    south: Math.min(southWest.lat, northEast.lat),
    west: Math.min(southWest.lng, northEast.lng),
    north: Math.max(southWest.lat, northEast.lat),
    east: Math.max(southWest.lng, northEast.lng),
  };
}
