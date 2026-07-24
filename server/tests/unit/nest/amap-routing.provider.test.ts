import { AmapRoutingProvider } from '../../../src/nest/maps/routing/amap-routing.provider';
import { gcj02ToWgs84, wgs84ToGcj02 } from '@trek/shared';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function successful(body: Record<string, unknown>): Response {
  return jsonResponse({
    status: '1',
    info: 'OK',
    infocode: '10000',
    ...body,
  });
}

function requestedUrl(fetchMock: ReturnType<typeof vi.fn>, index = 0): URL {
  return new URL(String(fetchMock.mock.calls[index][0]));
}

function pathResponse(polyline: string, distance = '1600', duration = '300'): Response {
  return successful({
    route: {
      paths: [
        {
          distance,
          cost: { duration },
          steps: [{ polyline }],
        },
      ],
    },
  });
}

describe('AmapRoutingProvider', () => {
  let provider: AmapRoutingProvider;

  beforeEach(() => {
    provider = new AmapRoutingProvider();
    vi.stubEnv('AMAP_WEB_SERVICE_KEY', 'test-amap-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('requires a Web Service key without making an upstream request', async () => {
    vi.stubEnv('AMAP_WEB_SERVICE_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      provider.route({
        profile: 'driving',
        waypoints: [
          { lat: 39.9, lng: 116.3 },
          { lat: 39.91, lng: 116.31 },
        ],
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('converts WGS-84 requests to GCJ-02 and route geometry back to WGS-84', async () => {
    const from = { lat: 39.908823, lng: 116.39747 };
    const to = { lat: 39.918823, lng: 116.40747 };
    const fromGcj = wgs84ToGcj02(from);
    const toGcj = wgs84ToGcj02(to);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(pathResponse(`${fromGcj.lng},${fromGcj.lat};${toGcj.lng},${toGcj.lat}`, '16914', '2303'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.route({ profile: 'driving', waypoints: [from, to] });

    const url = requestedUrl(fetchMock);
    expect(url.pathname).toBe('/v5/direction/driving');
    expect(url.searchParams.get('key')).toBe('test-amap-key');
    const [originLng, originLat] = (url.searchParams.get('origin') ?? '').split(',').map(Number);
    expect(originLat).toBeCloseTo(fromGcj.lat, 6);
    expect(originLng).toBeCloseTo(fromGcj.lng, 6);
    expect(result).toMatchObject({
      source: 'amap',
      distance: 16914,
      duration: 2303,
      legs: [{ from: [from.lat, from.lng], to: [to.lat, to.lng], distance: 16914, duration: 2303 }],
    });
    expect(result.coordinates[0][0]).toBeCloseTo(from.lat, 5);
    expect(result.coordinates[0][1]).toBeCloseTo(from.lng, 5);
    expect(result.coordinates.at(-1)?.[0]).toBeCloseTo(to.lat, 5);
    expect(result.coordinates.at(-1)?.[1]).toBeCloseTo(to.lng, 5);
  });

  it('composes multi-stop routes into matching geometry and per-leg totals', async () => {
    const points = [
      { lat: 39.9, lng: 116.3 },
      { lat: 39.91, lng: 116.31 },
      { lat: 39.92, lng: 116.32 },
    ];
    const providerPoints = points.map(wgs84ToGcj02);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        pathResponse(
          `${providerPoints[0].lng},${providerPoints[0].lat};${providerPoints[1].lng},${providerPoints[1].lat}`,
          '1000',
          '100',
        ),
      )
      .mockResolvedValueOnce(
        pathResponse(
          `${providerPoints[1].lng},${providerPoints[1].lat};${providerPoints[2].lng},${providerPoints[2].lat}`,
          '2000',
          '200',
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.route({ profile: 'walking', waypoints: points });

    expect(result.distance).toBe(3000);
    expect(result.duration).toBe(300);
    expect(result.legs).toHaveLength(2);
    expect(result.coordinates).toHaveLength(3);
  });

  it('reuses cached route legs for the same profile and waypoints', async () => {
    const points = [
      { lat: 39.9, lng: 116.3 },
      { lat: 39.91, lng: 116.31 },
    ];
    const providerPoints = points.map(wgs84ToGcj02);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        pathResponse(
          `${providerPoints[0].lng},${providerPoints[0].lat};${providerPoints[1].lng},${providerPoints[1].lat}`,
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await provider.route({ profile: 'cycling', waypoints: points });
    await provider.route({ profile: 'cycling', waypoints: points });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to legacy driving when v5 privileges are unavailable', async () => {
    const point = wgs84ToGcj02({ lat: 39.9, lng: 116.3 });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: '0',
          info: 'INSUFFICIENT_PRIVILEGES',
          infocode: '10012',
        }),
      )
      .mockResolvedValueOnce(
        successful({
          route: {
            paths: [
              {
                distance: '1200',
                duration: '180',
                steps: [{ polyline: `${point.lng},${point.lat};${point.lng + 0.01},${point.lat + 0.01}` }],
              },
            ],
          },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.route({
      profile: 'driving',
      waypoints: [
        { lat: 39.9, lng: 116.3 },
        { lat: 39.91, lng: 116.31 },
      ],
    });

    expect(requestedUrl(fetchMock, 0).pathname).toBe('/v5/direction/driving');
    expect(requestedUrl(fetchMock, 1).pathname).toBe('/v3/direction/driving');
    expect(result.distance).toBe(1200);
    expect(result.duration).toBe(180);
  });

  it('resolves transit city codes and preserves walking plus bus geometry order', async () => {
    const providerLine = [
      { lat: 39.91, lng: 116.4 },
      { lat: 39.92, lng: 116.41 },
      { lat: 39.93, lng: 116.42 },
    ];
    const fetchMock = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (url.pathname === '/v3/geocode/regeo') {
        return successful({
          regeocode: { addressComponent: { citycode: '010' } },
        });
      }
      return successful({
        route: {
          transits: [
            {
              distance: '5000',
              cost: { duration: '900' },
              segments: [
                {
                  walking: {
                    steps: [
                      {
                        polyline: {
                          polyline: `${providerLine[0].lng},${providerLine[0].lat};${providerLine[1].lng},${providerLine[1].lat}`,
                        },
                      },
                    ],
                  },
                  bus: {
                    buslines: [
                      {
                        polyline: {
                          polyline: `${providerLine[1].lng},${providerLine[1].lat};${providerLine[2].lng},${providerLine[2].lat}`,
                        },
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.route({
      profile: 'transit',
      waypoints: [
        { lat: 39.9, lng: 116.39 },
        { lat: 39.94, lng: 116.43 },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const routeUrl = [...fetchMock.mock.calls]
      .map((call) => new URL(String(call[0])))
      .find((url) => url.pathname === '/v5/direction/transit/integrated');
    expect(routeUrl?.searchParams.get('city1')).toBe('010');
    expect(routeUrl?.searchParams.get('city2')).toBe('010');
    expect(result.coordinates).toHaveLength(3);
    expect(result.coordinates[0][0]).toBeCloseTo(gcj02ToWgs84(providerLine[0]).lat, 6);
    expect(result.distance).toBe(5000);
    expect(result.duration).toBe(900);
  });

  it('maps quota errors to 429 without exposing the key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          status: '0',
          info: 'DAILY_QUERY_OVER_LIMIT',
          infocode: '10003',
        }),
      ),
    );

    const request = provider.route({
      profile: 'walking',
      waypoints: [
        { lat: 39.9, lng: 116.3 },
        { lat: 39.91, lng: 116.31 },
      ],
    });
    await expect(request).rejects.toMatchObject({ status: 429 });
    await expect(request).rejects.not.toThrow(/test-amap-key/);
  });
});
