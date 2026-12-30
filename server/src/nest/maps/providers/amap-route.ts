import { fromAmapLocation, toAmapLocation, type AmapRouteRequest, type AmapRouteResult } from '@trek/shared';

interface Polyline {
  polyline?: string | { polyline?: string };
}
interface Path {
  steps?: Polyline[];
  distance?: string | number;
  duration?: string | number;
  cost?: { duration?: string | number };
}
interface Transit extends Path {
  segments?: Array<{
    walking?: Path;
    bus?: { buslines?: Polyline[] };
    railway?: Polyline;
    taxi?: Polyline;
  }>;
}
interface RouteAnswer {
  route?: { paths?: Path[]; transits?: Transit[] };
  data?: { paths?: Path[] };
}
type Request = (path: string, params: Record<string, string>, signal: AbortSignal) => Promise<unknown>;
const PATHS = {
  driving: ['driving', '/v3/direction/driving'],
  walking: ['walking', '/v3/direction/walking'],
  cycling: ['bicycling', '/v4/direction/bicycling'],
  transit: ['transit/integrated', '/v3/direction/transit/integrated'],
} as const;

function measurements(path: Path | undefined) {
  const distance = Number(path?.distance ?? NaN);
  const duration = Number(path?.cost?.duration ?? path?.duration ?? NaN);
  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(duration) || duration < 0) {
    throw new Error('Amap did not return a usable route');
  }
  return { distance, duration };
}

function appendCoordinates(target: AmapRouteResult['coordinates'], added: AmapRouteResult['coordinates']): void {
  for (const point of added) {
    const previous = target.at(-1);
    if (previous?.[0] !== point[0] || previous[1] !== point[1]) target.push(point);
  }
}

function decode(segments: Array<Polyline | undefined>): AmapRouteResult['coordinates'] {
  const coordinates: AmapRouteResult['coordinates'] = [];
  for (const segment of segments) {
    const shape = segment?.polyline;
    const polyline = typeof shape === 'string' ? shape : shape?.polyline;
    if (!polyline) continue;
    for (const value of polyline.split(';')) {
      const point = fromAmapLocation(value);
      if (point && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180) {
        appendCoordinates(coordinates, [[point.lat, point.lng]]);
      }
    }
  }
  return coordinates;
}

function transitLines(path: Transit | undefined): Array<Polyline | undefined> {
  return (path?.segments ?? []).flatMap((segment) => [
    ...(segment.walking?.steps ?? []),
    ...(segment.bus?.buslines?.slice(0, 1) ?? []),
    segment.railway,
    segment.taxi,
  ]);
}

/** Route input and output are WGS-84, including every point along the geometry. */
export async function routeWithAmap(input: AmapRouteRequest, request: Request): Promise<AmapRouteResult> {
  const signal = AbortSignal.timeout(24_000);
  const cityCodes = new Map<string, Promise<string>>();
  const points = input.waypoints.map(({ lat, lng }) => toAmapLocation(lat, lng));
  const cityCode = (location: string) => {
    const existing = cityCodes.get(location);
    if (existing !== undefined) return existing;
    const lookup = request('/v3/geocode/regeo', { location, extensions: 'base' }, signal).then((value) => {
      const address = value as { regeocode?: { addressComponent?: { citycode?: unknown } } };
      const code = address.regeocode?.addressComponent?.citycode;
      if ((typeof code !== 'string' && typeof code !== 'number') || !/^\d{3,4}$/.test(String(code))) {
        throw new Error('Amap could not resolve the city');
      }
      return String(code);
    });
    cityCodes.set(location, lookup);
    return lookup;
  };

  async function fetchLeg(origin: string, destination: string) {
    const profile = input.profile;
    const [modernPath, legacyPath] = PATHS[profile];
    const common = { origin, destination };
    const modern: Record<string, string> = { ...common, show_fields: 'cost,polyline' };
    const legacy: Record<string, string> = { ...common };
    if (profile === 'driving') {
      modern.strategy = '32';
      legacy.strategy = '0';
    } else if (profile === 'transit') {
      const [from, to] = await Promise.all([cityCode(origin), cityCode(destination)]);
      Object.assign(modern, { city1: from, city2: to, strategy: '0' });
      Object.assign(legacy, { city: from, cityd: to, strategy: '0', extensions: 'all' });
    }
    let data: RouteAnswer;
    try {
      data = (await request('/v5/direction/' + modernPath, modern, signal)) as RouteAnswer;
    } catch (error) {
      if ((error as { infocode?: string } | null)?.infocode !== '10012') throw error;
      data = (await request(legacyPath, legacy, signal)) as RouteAnswer;
    }
    const path = profile === 'transit' ? data.route?.transits?.[0] : (data.route?.paths?.[0] ?? data.data?.paths?.[0]);
    const leg = measurements(path);
    const coordinates = decode(profile === 'transit' ? transitLines(path) : (path?.steps ?? []));
    if (coordinates.length < 2) throw new Error('Amap did not return route geometry');
    return { leg, coordinates };
  }

  const result: AmapRouteResult = { coordinates: [], legs: [], distance: 0, duration: 0 };
  // Start each batch only after the previous one has finished.
  async function appendBatch(start: number): Promise<void> {
    const end = Math.min(start + 3, points.length - 1);
    const batch = await Promise.all(
      points.slice(start, end).map((point, offset) => fetchLeg(point, points[start + offset + 1])),
    );
    for (const { leg, coordinates } of batch) {
      result.legs.push(leg);
      result.distance += leg.distance;
      result.duration += leg.duration;
      appendCoordinates(result.coordinates, coordinates);
    }
    if (end < points.length - 1) await appendBatch(end);
  }
  await appendBatch(0);
  return result;
}
