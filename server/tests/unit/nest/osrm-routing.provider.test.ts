import { OsrmRoutingProvider } from '../../../src/nest/maps/routing/osrm-routing.provider';

import { afterEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

afterEach(() => vi.unstubAllGlobals());

describe('OsrmRoutingProvider', () => {
  it('normalizes OSRM geometry and legs to the shared route contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: 'Ok',
        routes: [
          {
            geometry: {
              coordinates: [
                [2.3522, 48.8566],
                [2.36, 48.86],
              ],
            },
            distance: 1500,
            duration: 360,
            legs: [{ distance: 1500, duration: 360 }],
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await new OsrmRoutingProvider().route({
      profile: 'walking',
      waypoints: [
        { lat: 48.8566, lng: 2.3522 },
        { lat: 48.86, lng: 2.36 },
      ],
    });

    expect(new URL(String(fetchMock.mock.calls[0][0])).origin).toBe('https://routing.openstreetmap.de');
    expect(result).toEqual({
      coordinates: [
        [48.8566, 2.3522],
        [48.86, 2.36],
      ],
      distance: 1500,
      duration: 360,
      legs: [
        {
          from: [48.8566, 2.3522],
          to: [48.86, 2.36],
          distance: 1500,
          duration: 360,
        },
      ],
      source: 'osrm',
    });
  });

  it('rejects public-transit requests without making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      new OsrmRoutingProvider().route({
        profile: 'transit',
        waypoints: [
          { lat: 48.8566, lng: 2.3522 },
          { lat: 48.86, lng: 2.36 },
        ],
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a stable 404 when no route exists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ code: 'NoRoute', routes: [] })));
    await expect(
      new OsrmRoutingProvider().route({
        profile: 'driving',
        waypoints: [
          { lat: 48.8566, lng: 2.3522 },
          { lat: 48.86, lng: 2.36 },
        ],
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
