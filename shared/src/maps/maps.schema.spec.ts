import {
  mapsSearchRequestSchema,
  mapsAutocompleteRequestSchema,
  mapsReverseQuerySchema,
  mapsResolveUrlRequestSchema,
  mapsRouteRequestSchema,
  mapsRouteResultSchema,
} from './maps.schema';

import { describe, it, expect } from 'vitest';

describe('mapsSearchRequestSchema', () => {
  it('requires a non-empty query', () => {
    expect(mapsSearchRequestSchema.safeParse({ query: 'berlin' }).success).toBe(true);
    expect(mapsSearchRequestSchema.safeParse({ query: '' }).success).toBe(false);
    expect(mapsSearchRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('mapsAutocompleteRequestSchema', () => {
  it('caps input at 200 chars and allows an optional locationBias', () => {
    expect(mapsAutocompleteRequestSchema.safeParse({ input: 'be' }).success).toBe(true);
    expect(mapsAutocompleteRequestSchema.safeParse({ input: 'x'.repeat(201) }).success).toBe(false);
    expect(
      mapsAutocompleteRequestSchema.safeParse({
        input: 'be',
        locationBias: { low: { lat: 1, lng: 2 }, high: { lat: 3, lng: 4 } },
      }).success,
    ).toBe(true);
  });
});

describe('mapsReverseQuerySchema', () => {
  it('requires lat and lng as strings (the route parses them downstream)', () => {
    expect(mapsReverseQuerySchema.safeParse({ lat: '52.5', lng: '13.4' }).success).toBe(true);
    expect(mapsReverseQuerySchema.safeParse({ lat: '52.5' }).success).toBe(false);
  });
});

describe('mapsResolveUrlRequestSchema', () => {
  it('requires a non-empty url', () => {
    expect(
      mapsResolveUrlRequestSchema.safeParse({
        url: 'https://maps.app.goo.gl/x',
      }).success,
    ).toBe(true);
    expect(mapsResolveUrlRequestSchema.safeParse({ url: '' }).success).toBe(false);
  });
});

describe('mapsRouteRequestSchema', () => {
  const waypoints = [
    { lat: 39.90923, lng: 116.397428 },
    { lat: 39.990475, lng: 116.481499 },
  ];

  it('accepts bounded waypoints and every supported profile', () => {
    for (const profile of ['driving', 'walking', 'cycling', 'transit']) {
      expect(mapsRouteRequestSchema.safeParse({ waypoints, profile }).success).toBe(true);
    }
  });

  it('rejects fewer than two waypoints and invalid coordinate bounds', () => {
    expect(mapsRouteRequestSchema.safeParse({ waypoints: [waypoints[0]], profile: 'driving' }).success).toBe(false);
    expect(
      mapsRouteRequestSchema.safeParse({
        waypoints: [
          { lat: 91, lng: 116.3 },
          { lat: 39.9, lng: 116.4 },
        ],
        profile: 'driving',
      }).success,
    ).toBe(false);
  });
});

describe('mapsRouteResultSchema', () => {
  it('validates a normalized WGS-84 route result', () => {
    expect(
      mapsRouteResultSchema.safeParse({
        coordinates: [
          [39.90923, 116.397428],
          [39.990475, 116.481499],
        ],
        distance: 16_914,
        duration: 2_303,
        legs: [
          {
            from: [39.90923, 116.397428],
            to: [39.990475, 116.481499],
            distance: 16_914,
            duration: 2_303,
          },
        ],
        source: 'amap',
      }).success,
    ).toBe(true);
  });
});
