import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '../../../tests/helpers/render';
import { resetAllStores } from '../../../tests/helpers/store';
import { useSettingsStore } from '../../store/settingsStore';

vi.mock('./MapView', () => ({
  MapView: () => <div data-testid="leaflet-map" />,
}));
vi.mock('./MapViewGL', () => ({
  MapViewGL: () => <div data-testid="gl-map" />,
}));
vi.mock('./MapViewAmap', () => ({
  MapViewAmap: () => <div data-testid="amap-map" />,
}));

import { MapViewAuto } from './MapViewAuto';

afterEach(() => {
  cleanup();
  resetAllStores();
  vi.clearAllMocks();
});

describe('MapViewAuto', () => {
  it('uses AMap when the user selected it and the instance proxy is ready', async () => {
    useSettingsStore.setState((state) => ({
      settings: { ...state.settings, map_provider: 'amap' },
      instanceConfig: {
        regionProfile: 'cn',
        defaultLanguage: 'zh',
        languagePriority: 'instance-first',
        timezone: 'Asia/Shanghai',
        defaultCurrency: 'CNY',
        temperatureUnit: 'celsius',
        distanceUnit: 'metric',
        timeFormat: '24h',
        mapCenter: { lat: 35.8617, lng: 104.1954, zoom: 4 },
        mapDisplay: {
          renderer: 'amap',
          amap: {
            status: 'ready',
            jsApiKey: 'public-browser-key',
            serviceHost: '/api/maps/amap-service/_AMapService',
          },
        },
        dashboardFx: { from: 'CNY', to: 'USD' },
      },
    }));

    render(<MapViewAuto />);
    await waitFor(() => expect(screen.getByTestId('amap-map')).toBeTruthy());
  });

  it('falls back to Leaflet while AMap credentials are incomplete', () => {
    useSettingsStore.setState((state) => ({
      settings: { ...state.settings, map_provider: 'amap' },
      instanceConfig: {
        regionProfile: 'cn',
        defaultLanguage: 'zh',
        languagePriority: 'instance-first',
        timezone: 'Asia/Shanghai',
        defaultCurrency: 'CNY',
        temperatureUnit: 'celsius',
        distanceUnit: 'metric',
        timeFormat: '24h',
        mapCenter: { lat: 35.8617, lng: 104.1954, zoom: 4 },
        mapDisplay: {
          renderer: 'amap',
          amap: {
            status: 'missing-security-code',
            jsApiKey: null,
            serviceHost: null,
          },
        },
        dashboardFx: { from: 'CNY', to: 'USD' },
      },
    }));

    render(<MapViewAuto />);
    expect(screen.getByTestId('leaflet-map')).toBeTruthy();
  });

  it('keeps an explicit Mapbox choice ahead of the instance AMap default', async () => {
    useSettingsStore.setState((state) => ({
      settings: {
        ...state.settings,
        map_provider: 'mapbox-gl',
        mapbox_access_token: 'pk.test',
      },
    }));
    render(<MapViewAuto />);
    await waitFor(() => expect(screen.getByTestId('gl-map')).toBeTruthy());
  });
});
