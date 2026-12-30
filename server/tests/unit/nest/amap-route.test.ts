import { routeWithAmap } from '../../../src/nest/maps/providers/amap-route';
import { toAmapLocation } from '@trek/shared';

import { describe, expect, it, vi } from 'vitest';

const waypoints = [
  { lat: 39.90869, lng: 116.39124 },
  { lat: 39.935, lng: 116.412 },
];
const locations = waypoints.map(({ lat, lng }) => toAmapLocation(lat, lng));
const polyline = locations.join(';');
const path = { distance: '3400', cost: { duration: '610' }, steps: [{ polyline }] };

describe('Amap routing', () => {
  it.each([
    ['driving', 'driving'],
    ['walking', 'walking'],
    ['cycling', 'bicycling'],
  ] as const)('projects points in both directions for %s', async (profile, endpoint) => {
    const request = vi.fn().mockResolvedValue({ route: { paths: [path] } });
    const route = await routeWithAmap({ waypoints, profile }, request);
    expect(request).toHaveBeenCalledWith(
      '/v5/direction/' + endpoint,
      expect.objectContaining({ origin: locations[0], destination: locations[1] }),
      expect.any(AbortSignal),
    );
    expect(route.legs).toEqual([{ distance: 3400, duration: 610 }]);
    expect(route.coordinates[0][0]).toBeCloseTo(waypoints[0].lat, 5);
    expect(route.coordinates[0][1]).toBeCloseTo(waypoints[0].lng, 5);
  });

  it('uses the legacy cycling endpoint on API permission refusal', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('Access denied'), { infocode: '10012' }))
      .mockResolvedValueOnce({ data: { paths: [{ ...path, cost: undefined, duration: '610' }] } });
    expect((await routeWithAmap({ waypoints, profile: 'cycling' }, request)).distance).toBe(3400);
    expect(request.mock.calls.map(([url]) => url)).toEqual(['/v5/direction/bicycling', '/v4/direction/bicycling']);
  });

  it('resolves city codes and decodes transit segments', async () => {
    const request = vi.fn((url: string) =>
      Promise.resolve(
        url.endsWith('/regeo')
          ? { regeocode: { addressComponent: { citycode: '010' } } }
          : { route: { transits: [{ ...path, segments: [{ bus: { buslines: [{ polyline }] } }] }] } },
      ),
    );
    const route = await routeWithAmap({ waypoints, profile: 'transit' }, request);
    expect(request).toHaveBeenCalledWith(
      '/v5/direction/transit/integrated',
      expect.objectContaining({ city1: '010', city2: '010' }),
      expect.any(AbortSignal),
    );
    expect(route.coordinates).toHaveLength(2);
  });

  it('rejects an empty route instead of returning zero travel time', async () => {
    const request = vi.fn().mockResolvedValue({ route: { paths: [] } });
    await expect(routeWithAmap({ waypoints, profile: 'driving' }, request)).rejects.toThrow('usable route');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('limits parallel requests while preserving the order of longer routes', async () => {
    const stops = Array.from({ length: 8 }, (_, index) => ({ lat: 39.9, lng: 116.39 + index / 100 }));
    const points = stops.map(({ lat, lng }) => toAmapLocation(lat, lng));
    let active = 0;
    let peak = 0;
    const request = vi.fn(async (_endpoint: string, params: Record<string, string>) => {
      active += 1;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active -= 1;
      const distance = points.indexOf(params.destination);
      return {
        route: {
          paths: [
            {
              ...path,
              distance,
              steps: [{ polyline: [params.origin, params.destination].join(';') }],
            },
          ],
        },
      };
    });
    const route = await routeWithAmap({ waypoints: stops, profile: 'driving' }, request);
    expect(peak).toBe(3);
    expect(route.legs.map(({ distance }) => distance)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(route.coordinates).toHaveLength(stops.length);
  });
});
