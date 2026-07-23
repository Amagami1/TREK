import { resolveInstanceDefaults } from '../../../src/config/instanceDefaults';

import { describe, expect, it, vi } from 'vitest';

describe('resolveInstanceDefaults', () => {
  it('selects China-friendly defaults with TREK_REGION=cn', () => {
    expect(resolveInstanceDefaults({ TREK_REGION: 'cn' }, vi.fn())).toMatchObject({
      regionProfile: 'cn',
      defaultLanguage: 'zh',
      languagePriority: 'instance-first',
      timezone: 'Asia/Shanghai',
      defaultCurrency: 'CNY',
      temperatureUnit: 'celsius',
      timeFormat: '24h',
      mapCenter: { lat: 35.8617, lng: 104.1954, zoom: 4 },
      mapDisplay: {
        renderer: 'leaflet',
        amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
      },
      dashboardFx: { from: 'CNY', to: 'USD' },
    });
  });

  it('keeps the legacy-compatible global profile', () => {
    expect(resolveInstanceDefaults({}, vi.fn())).toMatchObject({
      regionProfile: 'global',
      defaultLanguage: 'en',
      languagePriority: 'browser-first',
      timezone: 'UTC',
      defaultCurrency: 'EUR',
      mapDisplay: {
        renderer: 'leaflet',
        amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
      },
    });
  });

  it('reports missing AMap browser credentials without exposing partial values', () => {
    expect(
      resolveInstanceDefaults(
        {
          TREK_REGION: 'cn',
          TREK_MAPS_PROVIDER: 'amap',
          AMAP_JS_API_KEY: 'public-browser-key',
        },
        vi.fn(),
      ).mapDisplay,
    ).toEqual({
      renderer: 'amap',
      amap: { status: 'missing-security-code', jsApiKey: null, serviceHost: null },
    });
  });

  it('publishes only the browser key and same-origin proxy when AMap is ready', () => {
    expect(
      resolveInstanceDefaults(
        {
          TREK_REGION: 'cn',
          TREK_MAPS_PROVIDER: 'amap',
          AMAP_JS_API_KEY: 'public-browser-key',
          AMAP_JS_API_SECURITY_CODE: 'server-only-secret',
        },
        vi.fn(),
      ).mapDisplay,
    ).toEqual({
      renderer: 'amap',
      amap: {
        status: 'ready',
        jsApiKey: 'public-browser-key',
        serviceHost: '/api/maps/amap-service/_AMapService',
      },
    });
  });

  it('allows explicitly keeping Leaflet in a China AMap-search deployment', () => {
    expect(
      resolveInstanceDefaults(
        {
          TREK_REGION: 'cn',
          TREK_MAPS_PROVIDER: 'amap',
          TREK_MAP_RENDERER: 'leaflet',
          AMAP_JS_API_KEY: 'public-browser-key',
          AMAP_JS_API_SECURITY_CODE: 'server-only-secret',
        },
        vi.fn(),
      ).mapDisplay,
    ).toEqual({
      renderer: 'leaflet',
      amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
    });
  });

  it('accepts validated overrides', () => {
    const resolved = resolveInstanceDefaults(
      {
        TREK_REGION: 'cn',
        DEFAULT_LANGUAGE: 'ja',
        DEFAULT_LANGUAGE_PRIORITY: 'browser-first',
        TZ: 'Asia/Tokyo',
        DEFAULT_CURRENCY: 'jpy',
        DEFAULT_TEMPERATURE_UNIT: 'fahrenheit',
        DEFAULT_DISTANCE_UNIT: 'imperial',
        DEFAULT_TIME_FORMAT: '12h',
        DEFAULT_MAP_LAT: '35.68',
        DEFAULT_MAP_LNG: '139.76',
        DEFAULT_MAP_ZOOM: '8',
        DEFAULT_FX_FROM: 'JPY',
        DEFAULT_FX_TO: 'CNY',
      },
      vi.fn(),
    );

    expect(resolved).toMatchObject({
      defaultLanguage: 'ja',
      languagePriority: 'browser-first',
      timezone: 'Asia/Tokyo',
      defaultCurrency: 'JPY',
      temperatureUnit: 'fahrenheit',
      distanceUnit: 'imperial',
      timeFormat: '12h',
      mapCenter: { lat: 35.68, lng: 139.76, zoom: 8 },
      dashboardFx: { from: 'JPY', to: 'CNY' },
    });
  });

  it('warns and falls back for invalid overrides', () => {
    const warn = vi.fn();
    const resolved = resolveInstanceDefaults(
      {
        TREK_REGION: 'cn',
        DEFAULT_CURRENCY: 'yuan',
        DEFAULT_MAP_LAT: '120',
        DEFAULT_MAP_ZOOM: '-1',
        TZ: 'Mars/Olympus',
      },
      warn,
    );

    expect(resolved.defaultCurrency).toBe('CNY');
    expect(resolved.mapCenter).toEqual({ lat: 35.8617, lng: 104.1954, zoom: 4 });
    expect(resolved.timezone).toBe('Asia/Shanghai');
    expect(warn).toHaveBeenCalledTimes(4);
  });
});
