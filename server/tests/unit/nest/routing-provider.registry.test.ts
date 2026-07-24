import { AmapRoutingProvider } from '../../../src/nest/maps/routing/amap-routing.provider';
import { OsrmRoutingProvider } from '../../../src/nest/maps/routing/osrm-routing.provider';
import {
  configuredRoutingProviderId,
  RoutingProviderRegistry,
} from '../../../src/nest/maps/routing/routing-provider.registry';

import { describe, expect, it } from 'vitest';

describe('RoutingProviderRegistry', () => {
  it('defaults to OSRM globally and follows AMap map configuration in China', () => {
    expect(configuredRoutingProviderId(undefined, undefined)).toBe('osrm');
    expect(configuredRoutingProviderId(undefined, ' amap ')).toBe('amap');
    expect(configuredRoutingProviderId(' OSRM ', 'amap')).toBe('osrm');
  });

  it('registers AMap and exposes OSRM as its fallback', () => {
    const osrm = new OsrmRoutingProvider();
    const amap = new AmapRoutingProvider();
    const registry = new RoutingProviderRegistry(osrm, amap);
    expect(registry.ids()).toEqual(['osrm', 'amap']);
    expect(registry.resolve('amap')).toBe(amap);
    expect(registry.fallback(amap)).toBe(osrm);
    expect(registry.fallback(osrm)).toBeNull();
  });

  it('fails explicitly for an unavailable provider', () => {
    const registry = new RoutingProviderRegistry(new OsrmRoutingProvider());
    expect(() => registry.resolve('amap')).toThrow(/not available.*osrm/i);
  });
});
