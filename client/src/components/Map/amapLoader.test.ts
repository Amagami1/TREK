import { afterEach, describe, expect, it, vi } from 'vitest';

const load = vi.hoisted(() => vi.fn());
vi.mock('@amap/amap-jsapi-loader', () => ({ load }));

import { loadAmapJsApi, resetAmapLoaderForTests } from './amapLoader';

afterEach(() => {
  resetAmapLoaderForTests();
  vi.clearAllMocks();
});

describe('loadAmapJsApi', () => {
  it('publishes only the same-origin serviceHost and reuses one loader request', async () => {
    const namespace = { Map: vi.fn() };
    load.mockResolvedValue(namespace);

    const first = loadAmapJsApi('public-browser-key', '/api/maps/amap-service/_AMapService');
    const second = loadAmapJsApi('public-browser-key', '/api/maps/amap-service/_AMapService');

    await expect(first).resolves.toBe(namespace);
    await expect(second).resolves.toBe(namespace);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith({ key: 'public-browser-key', version: '2.0' });
    expect(window._AMapSecurityConfig).toEqual({
      serviceHost: '/api/maps/amap-service/_AMapService',
    });
    expect(window._AMapSecurityConfig).not.toHaveProperty('securityJsCode');
  });

  it('rejects an attempt to reload the global API with different credentials', async () => {
    load.mockResolvedValue({ Map: vi.fn() });
    await loadAmapJsApi('first-key', '/api/maps/amap-service/_AMapService');

    await expect(loadAmapJsApi('second-key', '/api/maps/amap-service/_AMapService')).rejects.toThrow(
      'AMap JS API was already loaded with different configuration'
    );
    expect(load).toHaveBeenCalledTimes(1);
  });
});
