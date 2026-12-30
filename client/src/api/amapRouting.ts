import {
  AMAP_ROUTE_MAX_WAYPOINTS,
  amapRouteResultSchema,
  isOutsideChina,
  type AmapRouteProfile,
  type AmapRouteResult,
} from '@trek/shared';
import type { Waypoint } from '../types';
import apiClient from './client';

export async function fetchAmapRoute(
  profile: AmapRouteProfile,
  waypoints: Waypoint[],
  signal?: AbortSignal
): Promise<AmapRouteResult> {
  if (waypoints.some(({ lat, lng }) => isOutsideChina(lat, lng))) throw new Error('Outside Amap routing coverage');
  const route: AmapRouteResult = { coordinates: [], distance: 0, duration: 0, legs: [] };
  for (let start = 0; start < waypoints.length - 1; start += AMAP_ROUTE_MAX_WAYPOINTS - 1) {
    const points = waypoints.slice(start, start + AMAP_ROUTE_MAX_WAYPOINTS).map(({ lat, lng }) => ({ lat, lng }));
    const response = await apiClient.post('/maps/amap-route', { profile, waypoints: points }, { signal });
    const part = amapRouteResultSchema.parse(response.data);
    if (part.legs.length !== points.length - 1) throw new Error('Amap returned a different number of route legs');
    const previous = route.coordinates[route.coordinates.length - 1];
    const [first] = part.coordinates;
    const sharedEndpoint = previous && previous[0] === first[0] && previous[1] === first[1];
    for (const coordinate of sharedEndpoint ? part.coordinates.slice(1) : part.coordinates) {
      route.coordinates.push(coordinate);
    }
    route.legs.push(...part.legs);
    route.distance += part.distance;
    route.duration += part.duration;
  }
  return route;
}
