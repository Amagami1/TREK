export const INTERNAL_COORDINATE_SYSTEM = 'wgs84' as const;

export type CoordinateSystem = typeof INTERNAL_COORDINATE_SYSTEM | 'gcj02';

export interface GeoPoint {
  lat: number;
  lng: number;
}

const PI = Math.PI;
const AXIS = 6378245.0;
const ECCENTRICITY_SQUARED = 0.006693421622965943;

/**
 * GCJ-02 applies only inside mainland China. Providers still use WGS-84 for
 * points outside this envelope, so conversions must be a strict identity there.
 */
export function isGcj02Region({ lat, lng }: GeoPoint): boolean {
  return lng >= 72.004 && lng <= 137.8347 && lat >= 0.8293 && lat <= 55.8271;
}

function transformLatitude(x: number, y: number): number {
  let value = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  value += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  value += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
  value += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  return value;
}

function transformLongitude(x: number, y: number): number {
  let value = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  value += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  value += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
  value += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  return value;
}

/** Convert TREK's canonical WGS-84 coordinate to a provider's GCJ-02 point. */
export function wgs84ToGcj02(point: GeoPoint): GeoPoint {
  if (!isGcj02Region(point)) return { ...point };

  let deltaLat = transformLatitude(point.lng - 105, point.lat - 35);
  let deltaLng = transformLongitude(point.lng - 105, point.lat - 35);
  const radLat = point.lat / 180 * PI;
  let magic = Math.sin(radLat);
  magic = 1 - ECCENTRICITY_SQUARED * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  deltaLat = deltaLat * 180 / ((AXIS * (1 - ECCENTRICITY_SQUARED)) / (magic * sqrtMagic) * PI);
  deltaLng = deltaLng * 180 / (AXIS / sqrtMagic * Math.cos(radLat) * PI);

  return { lat: point.lat + deltaLat, lng: point.lng + deltaLng };
}

/**
 * Convert a GCJ-02 provider response back to canonical WGS-84. Iterating the
 * forward transform keeps round trips within sub-metre precision in practice.
 */
export function gcj02ToWgs84(point: GeoPoint): GeoPoint {
  if (!isGcj02Region(point)) return { ...point };

  let guess = { ...point };
  for (let i = 0; i < 8; i++) {
    const converted = wgs84ToGcj02(guess);
    const deltaLat = converted.lat - point.lat;
    const deltaLng = converted.lng - point.lng;
    guess = { lat: guess.lat - deltaLat, lng: guess.lng - deltaLng };
    if (Math.abs(deltaLat) < 1e-8 && Math.abs(deltaLng) < 1e-8) break;
  }
  return guess;
}

export function convertCoordinates(point: GeoPoint, from: CoordinateSystem, to: CoordinateSystem): GeoPoint {
  if (from === to) return { ...point };
  if (from === 'wgs84' && to === 'gcj02') return wgs84ToGcj02(point);
  if (from === 'gcj02' && to === 'wgs84') return gcj02ToWgs84(point);
  return { ...point };
}
