import { describe, expect, it } from 'vitest';
import {
  convertCoordinates,
  gcj02ToWgs84,
  isGcj02Region,
  wgs84ToGcj02,
} from './coordinates';

describe('map coordinate boundary', () => {
  const beijingWgs84 = { lat: 39.908823, lng: 116.39747 };

  it('detects whether GCJ-02 conversion applies', () => {
    expect(isGcj02Region(beijingWgs84)).toBe(true);
    expect(isGcj02Region({ lat: 35.681236, lng: 139.767125 })).toBe(false);
  });

  it('converts WGS-84 to the expected GCJ-02 vicinity', () => {
    const result = wgs84ToGcj02(beijingWgs84);
    expect(result.lat).toBeCloseTo(39.910226, 5);
    expect(result.lng).toBeCloseTo(116.403714, 5);
  });

  it('round-trips mainland coordinates without storing provider offset', () => {
    const providerPoint = wgs84ToGcj02(beijingWgs84);
    const internalPoint = gcj02ToWgs84(providerPoint);
    expect(internalPoint.lat).toBeCloseTo(beijingWgs84.lat, 7);
    expect(internalPoint.lng).toBeCloseTo(beijingWgs84.lng, 7);
  });

  it('leaves coordinates outside mainland China unchanged', () => {
    const tokyo = { lat: 35.681236, lng: 139.767125 };
    expect(convertCoordinates(tokyo, 'wgs84', 'gcj02')).toEqual(tokyo);
    expect(convertCoordinates(tokyo, 'gcj02', 'wgs84')).toEqual(tokyo);
  });
});
