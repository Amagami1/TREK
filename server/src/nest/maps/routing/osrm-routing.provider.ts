import type { RoutingProvider } from './routing-provider';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { MapsRouteRequest, MapsRouteResult, RouteProfile } from '@trek/shared';

const OSRM_REQUEST_TIMEOUT_MS = 12_000;

const OSRM_PROFILE_BASE: Record<Exclude<RouteProfile, 'transit'>, string> = {
  driving: 'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  walking: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  cycling: 'https://routing.openstreetmap.de/routed-bike/route/v1/bike',
};

interface OsrmRouteResponse {
  code?: unknown;
  routes?: Array<{
    geometry?: { coordinates?: Array<[number, number]> };
    distance?: unknown;
    duration?: unknown;
    legs?: Array<{ distance?: unknown; duration?: unknown }>;
  }>;
}

function numeric(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function routeError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

@Injectable()
export class OsrmRoutingProvider implements RoutingProvider {
  readonly id = 'osrm';

  async route(input: MapsRouteRequest): Promise<MapsRouteResult> {
    if (input.profile === 'transit') {
      throw new ServiceUnavailableException('OSRM does not support public-transit routing');
    }

    const coordinates = input.waypoints.map((point) => `${point.lng},${point.lat}`).join(';');
    const url = new URL(`${OSRM_PROFILE_BASE[input.profile]}/${coordinates}`);
    url.search = new URLSearchParams({
      overview: 'full',
      geometries: 'geojson',
      annotations: 'distance,duration',
      steps: 'false',
    }).toString();

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(OSRM_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw routeError('OSRM routing service is unreachable', 502);
    }

    if (!response.ok) {
      throw routeError(`OSRM routing service returned HTTP ${response.status}`, response.status);
    }

    let data: OsrmRouteResponse;
    try {
      data = (await response.json()) as OsrmRouteResponse;
    } catch {
      throw routeError('OSRM routing service returned an invalid response', 502);
    }

    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) {
      throw routeError('No route found', 404);
    }

    const geometry = route.geometry?.coordinates ?? [];
    const routeCoordinates = geometry
      .map(([lng, lat]) => [lat, lng] as [number, number])
      .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
    if (routeCoordinates.length < 2) {
      throw routeError('OSRM routing service returned no route geometry', 502);
    }

    const legs = (route.legs ?? []).map((leg, index) => ({
      from: [input.waypoints[index].lat, input.waypoints[index].lng] as [number, number],
      to: [input.waypoints[index + 1].lat, input.waypoints[index + 1].lng] as [number, number],
      distance: numeric(leg.distance),
      duration: numeric(leg.duration),
    }));

    return {
      coordinates: routeCoordinates,
      distance: numeric(route.distance),
      duration: numeric(route.duration),
      legs,
      source: this.id,
    };
  }
}
