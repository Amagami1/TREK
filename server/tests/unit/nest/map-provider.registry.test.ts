import { AmapMapProvider } from '../../../src/nest/maps/providers/amap-map.provider';
import { GlobalMapProvider } from '../../../src/nest/maps/providers/global-map.provider';
import {
  normalizeProviderPlace,
  toInternalCoordinates,
  toProviderCoordinates,
} from '../../../src/nest/maps/providers/map-provider';
import { configuredMapProviderId, MapProviderRegistry } from '../../../src/nest/maps/providers/map-provider.registry';
import { wgs84ToGcj02 } from '@trek/shared';

import { describe, expect, it } from 'vitest';

describe('MapProviderRegistry', () => {
  it('defaults to the existing global provider', () => {
    const registry = new MapProviderRegistry(new GlobalMapProvider());
    expect(registry.ids()).toEqual(['global']);
    expect(registry.resolve('global').id).toBe('global');
  });

  it('registers the AMap adapter when Nest supplies it', () => {
    const registry = new MapProviderRegistry(new GlobalMapProvider(), new AmapMapProvider());
    expect(registry.ids()).toEqual(['global', 'amap']);
    expect(registry.resolve('amap')).toBeInstanceOf(AmapMapProvider);
  });

  it('normalizes configured provider names', () => {
    expect(configuredMapProviderId(undefined)).toBe('global');
    expect(configuredMapProviderId(' GLOBAL ')).toBe('global');
  });

  it('fails explicitly when a configured provider is unavailable', () => {
    const registry = new MapProviderRegistry(new GlobalMapProvider());
    expect(() => registry.resolve('amap')).toThrow(/not available.*global/i);
    try {
      registry.resolve('amap');
    } catch (error) {
      expect((error as { getStatus?: () => number }).getStatus?.()).toBe(503);
    }
  });
});

describe('provider coordinate boundary', () => {
  const amapShape = { nativeCoordinateSystem: 'gcj02' as const };
  const beijing = { lat: 39.908823, lng: 116.39747 };

  it('converts internal WGS-84 points before a GCJ-02 provider call', () => {
    expect(toProviderCoordinates(beijing, amapShape)).toEqual(wgs84ToGcj02(beijing));
  });

  it('normalizes provider result records back to WGS-84', () => {
    const providerPoint = wgs84ToGcj02(beijing);
    const place = normalizeProviderPlace({ name: 'Tiananmen', ...providerPoint }, amapShape);
    expect(place.lat).toBeCloseTo(beijing.lat, 7);
    expect(place.lng).toBeCloseTo(beijing.lng, 7);
  });

  it('exposes the same conversion for non-place provider results', () => {
    const internal = toInternalCoordinates(wgs84ToGcj02(beijing), amapShape);
    expect(internal.lat).toBeCloseTo(beijing.lat, 7);
    expect(internal.lng).toBeCloseTo(beijing.lng, 7);
  });
});
