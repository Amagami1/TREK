/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlace, buildReservation } from '../../../tests/helpers/factories';
import { render, waitFor } from '../../../tests/helpers/render';

const amapMock = vi.hoisted(() => {
  const maps: any[] = [];
  const markers: any[] = [];
  const polylines: any[] = [];
  const circles: any[] = [];

  class LngLat {
    constructor(
      private lng: number,
      private lat: number
    ) {}
    getLng() {
      return this.lng;
    }
    getLat() {
      return this.lat;
    }
  }

  class AmapMap {
    handlers = new Map<string, (...args: any[]) => void>();
    add = vi.fn();
    remove = vi.fn();
    destroy = vi.fn();
    setZoomAndCenter = vi.fn();
    panTo = vi.fn();
    setFitView = vi.fn();
    getZoom = vi.fn(() => 10);
    containerToLngLat = vi.fn(() => new LngLat(116.4037, 39.9102));
    constructor(
      public container: HTMLElement,
      public options: any
    ) {
      maps.push(this);
      queueMicrotask(() => this.handlers.get('complete')?.());
    }
    on(type: string, callback: (...args: any[]) => void) {
      this.handlers.set(type, callback);
    }
    getBounds() {
      return {
        getSouthWest: () => new LngLat(116.2, 39.8),
        getNorthEast: () => new LngLat(116.6, 40),
      };
    }
    getContainer() {
      return this.container;
    }
    emit(type: string, payload?: any) {
      this.handlers.get(type)?.(payload);
    }
  }

  class Marker {
    handlers = new Map<string, (...args: any[]) => void>();
    setPosition = vi.fn((position: any) => {
      this.options.position = position;
    });
    setContent = vi.fn((content: HTMLElement) => {
      this.options.content = content;
    });
    constructor(public options: any) {
      markers.push(this);
    }
    on(type: string, callback: (...args: any[]) => void) {
      this.handlers.set(type, callback);
    }
    emit(type: string, payload?: any) {
      this.handlers.get(type)?.(payload);
    }
  }

  class Polyline {
    constructor(public options: any) {
      polylines.push(this);
    }
  }

  class Circle {
    setCenter = vi.fn((center: any) => {
      this.options.center = center;
    });
    setRadius = vi.fn((radius: number) => {
      this.options.radius = radius;
    });
    constructor(public options: any) {
      circles.push(this);
    }
  }

  class Pixel {
    constructor(
      public x: number,
      public y: number
    ) {}
  }

  return {
    namespace: { Map: AmapMap, Marker, Polyline, Circle, Pixel },
    maps,
    markers,
    polylines,
    circles,
    LngLat,
    reset() {
      maps.length = 0;
      markers.length = 0;
      polylines.length = 0;
      circles.length = 0;
    },
  };
});

const geoMock = vi.hoisted(() => ({
  value: {
    position: null as null | {
      lat: number;
      lng: number;
      accuracy: number;
      heading: number | null;
      speed: number | null;
      timestamp: number;
    },
    mode: 'off' as 'off' | 'show' | 'follow',
    error: null as string | null,
    cycleMode: vi.fn(),
    setMode: vi.fn(),
  },
}));

vi.mock('./amapLoader', () => ({
  loadAmapJsApi: vi.fn(async () => amapMock.namespace),
}));

vi.mock('../../hooks/useGeolocation', () => ({
  useGeolocation: vi.fn(() => geoMock.value),
}));

import { loadAmapJsApi } from './amapLoader';
import { MapViewAmap } from './MapViewAmap';

afterEach(() => {
  amapMock.reset();
  geoMock.value.position = null;
  geoMock.value.mode = 'off';
  geoMock.value.error = null;
  vi.clearAllMocks();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

describe('MapViewAmap', () => {
  it('loads JS API through the same-origin proxy and renders converted markers', async () => {
    const place = buildPlace({ id: 42, lat: 39.908823, lng: 116.39747, name: '故宫' });
    const onMarkerClick = vi.fn();

    render(
      <MapViewAmap
        jsApiKey="public-browser-key"
        serviceHost="/api/maps/amap-service/_AMapService"
        places={[place]}
        onMarkerClick={onMarkerClick}
        fitKey={1}
      />
    );

    await waitFor(() => expect(amapMock.markers).toHaveLength(1));
    expect(loadAmapJsApi).toHaveBeenCalledWith('public-browser-key', '/api/maps/amap-service/_AMapService');
    expect(amapMock.markers[0].options.position[0]).toBeGreaterThan(116.4);
    expect(amapMock.markers[0].options.position[1]).toBeGreaterThan(39.91);
    amapMock.markers[0].emit('click');
    expect(onMarkerClick).toHaveBeenCalledWith(42);
    expect(amapMock.maps[0].setFitView).toHaveBeenCalled();
  });

  it('converts map click and right-click coordinates back to WGS-84', async () => {
    const onMapClick = vi.fn();
    const onMapContextMenu = vi.fn();
    render(
      <MapViewAmap
        jsApiKey="public-browser-key"
        serviceHost="/api/maps/amap-service/_AMapService"
        onMapClick={onMapClick}
        onMapContextMenu={onMapContextMenu}
      />
    );
    await waitFor(() => expect(amapMock.maps).toHaveLength(1));
    const map = amapMock.maps[0];
    map.emit('click', { lnglat: new amapMock.LngLat(116.4037, 39.9102) });
    map.emit('rightclick', {
      lnglat: new amapMock.LngLat(116.4037, 39.9102),
      originEvent: new MouseEvent('contextmenu'),
    });

    expect(onMapClick).toHaveBeenCalledWith({
      latlng: {
        lat: expect.closeTo(39.9088, 3),
        lng: expect.closeTo(116.3975, 3),
      },
    });
    expect(onMapContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        latlng: {
          lat: expect.closeTo(39.9088, 3),
          lng: expect.closeTo(116.3975, 3),
        },
      })
    );
  });

  it('converts route geometry before drawing it on the AMap canvas', async () => {
    render(
      <MapViewAmap
        jsApiKey="public-browser-key"
        serviceHost="/api/maps/amap-service/_AMapService"
        route={[
          [
            [39.908823, 116.39747],
            [39.916345, 116.397155],
          ],
        ]}
      />
    );
    await waitFor(() => expect(amapMock.polylines).toHaveLength(1));
    const path = amapMock.polylines[0].options.path;
    expect(path[0][0]).toBeGreaterThan(116.4);
    expect(path[0][1]).toBeGreaterThan(39.91);
  });

  it('draws visible transport reservations and opens their detail from an endpoint', async () => {
    const onReservationClick = vi.fn();
    const reservation = buildReservation({
      id: 77,
      type: 'train',
      title: 'G1 北京南 → 上海虹桥',
      endpoints: [
        {
          role: 'from',
          sequence: 0,
          name: '北京南站',
          code: 'BJN',
          lat: 39.8652,
          lng: 116.3789,
          timezone: 'Asia/Shanghai',
          local_time: '07:00',
          local_date: '2026-08-01',
        },
        {
          role: 'to',
          sequence: 1,
          name: '上海虹桥站',
          code: 'AOH',
          lat: 31.1967,
          lng: 121.327,
          timezone: 'Asia/Shanghai',
          local_time: '11:30',
          local_date: '2026-08-01',
        },
      ],
    });

    render(
      <MapViewAmap
        jsApiKey="public-browser-key"
        serviceHost="/api/maps/amap-service/_AMapService"
        reservations={[reservation]}
        visibleConnectionIds={[77]}
        onReservationClick={onReservationClick}
      />
    );

    await waitFor(() => expect(amapMock.polylines).toHaveLength(1));
    expect(amapMock.markers).toHaveLength(2);
    expect(amapMock.polylines[0].options.path[0][0]).toBeGreaterThan(116.38);
    expect(amapMock.markers[0].options.content).toHaveAttribute('aria-label', '北京南站 · G1 北京南 → 上海虹桥');

    amapMock.markers[0].emit('click');
    expect(onReservationClick).toHaveBeenCalledWith(77);
  });

  it('does not draw a transport reservation until its connection is enabled', async () => {
    const reservation = buildReservation({
      id: 78,
      type: 'flight',
      endpoints: [
        {
          role: 'from',
          sequence: 0,
          name: '北京首都',
          code: 'PEK',
          lat: 40.0799,
          lng: 116.6031,
          timezone: null,
          local_time: null,
          local_date: null,
        },
        {
          role: 'to',
          sequence: 1,
          name: '上海虹桥',
          code: 'SHA',
          lat: 31.1979,
          lng: 121.3363,
          timezone: null,
          local_time: null,
          local_date: null,
        },
      ],
    });

    render(
      <MapViewAmap
        jsApiKey="public-browser-key"
        serviceHost="/api/maps/amap-service/_AMapService"
        reservations={[reservation]}
        visibleConnectionIds={[]}
      />
    );

    await waitFor(() => expect(amapMock.maps).toHaveLength(1));
    expect(amapMock.polylines).toHaveLength(0);
    expect(amapMock.markers).toHaveLength(0);
  });

  it('shows and follows the live mobile location using converted AMap coordinates', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    geoMock.value.position = {
      lat: 39.908823,
      lng: 116.39747,
      accuracy: 18,
      heading: 35,
      speed: null,
      timestamp: Date.now(),
    };
    geoMock.value.mode = 'follow';

    render(<MapViewAmap jsApiKey="public-browser-key" serviceHost="/api/maps/amap-service/_AMapService" />);

    await waitFor(() => expect(amapMock.circles).toHaveLength(1));
    const locationPosition = amapMock.markers[0].options.position;
    expect(locationPosition[0]).toBeGreaterThan(116.4);
    expect(locationPosition[1]).toBeGreaterThan(39.91);
    expect(amapMock.circles[0].options.radius).toBe(18);
    expect(amapMock.maps[0].setZoomAndCenter).toHaveBeenCalledWith(16, locationPosition);
    expect(document.querySelector('button[aria-label="Stop following"]')).toBeInTheDocument();
  });
});
