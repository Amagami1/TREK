import { describe, expect, it } from 'vitest';

import { fromAmapBounds, fromAmapLngLat, toAmapPath, toAmapPosition } from './amapCoordinates';

function lngLat(lng: number, lat: number) {
  return { getLng: () => lng, getLat: () => lat };
}

describe('AMap display coordinate boundary', () => {
  it('converts WGS-84 Beijing coordinates into AMap lng/lat order', () => {
    const [lng, lat] = toAmapPosition([39.908823, 116.39747]);
    expect(lng).toBeGreaterThan(116.4);
    expect(lat).toBeGreaterThan(39.91);
  });

  it('round-trips a clicked AMap coordinate back to WGS-84', () => {
    const [lng, lat] = toAmapPosition([39.908823, 116.39747]);
    const restored = fromAmapLngLat(lngLat(lng, lat));
    expect(restored.lat).toBeCloseTo(39.908823, 6);
    expect(restored.lng).toBeCloseTo(116.39747, 6);
  });

  it('converts route geometry without changing tuple order in TREK', () => {
    const converted = toAmapPath([
      [39.908823, 116.39747],
      [39.916345, 116.397155],
    ]);
    expect(converted).toHaveLength(2);
    expect(converted[0][0]).toBeGreaterThan(116);
    expect(converted[0][1]).toBeLessThan(40);
  });

  it('returns WGS-84 viewport bounds to POI exploration', () => {
    const sw = toAmapPosition([39.8, 116.2]);
    const ne = toAmapPosition([40, 116.6]);
    const bbox = fromAmapBounds({
      getSouthWest: () => lngLat(sw[0], sw[1]),
      getNorthEast: () => lngLat(ne[0], ne[1]),
    });
    expect(bbox).toEqual({
      south: expect.closeTo(39.8, 6),
      west: expect.closeTo(116.2, 6),
      north: expect.closeTo(40, 6),
      east: expect.closeTo(116.6, 6),
    });
  });
});
