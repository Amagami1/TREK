/* eslint-disable @typescript-eslint/no-explicit-any */
import { Bike, Bus, Car, CarTaxiFront, Plane, Route, Sailboat, Ship, Train, TramFront } from 'lucide-react';
import { createElement, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useTransportRoutes } from '../../hooks/useTransportRoutes';
import { useTranslation } from '../../i18n';
import { useSettingsStore } from '../../store/settingsStore';
import type { Place, Reservation } from '../../types';
import { fromAmapBounds, fromAmapLngLat, toAmapPath, toAmapPosition } from './amapCoordinates';
import { loadAmapJsApi } from './amapLoader';
import LocationButton from './LocationButton';
import type { Poi } from './poiCategories';
import { buildAmapReservationOverlays, type AmapTransportType } from './reservationsAmap';

interface Props {
  jsApiKey: string;
  serviceHost: string;
  places?: Place[];
  dayPlaces?: Place[];
  route?: [number, number][][] | null;
  selectedPlaceId?: number | null;
  onMarkerClick?: (id: number) => void;
  onMapClick?: (info: { latlng: { lat: number; lng: number } }) => void;
  onMapContextMenu?:
    | ((info: { latlng: { lat: number; lng: number }; originalEvent: MouseEvent | TouchEvent }) => void)
    | null;
  center?: [number, number];
  zoom?: number;
  fitKey?: number | null;
  dayOrderMap?: Record<number, number[] | null>;
  leftWidth?: number;
  rightWidth?: number;
  hasInspector?: boolean;
  hasDayDetail?: boolean;
  reservations?: Reservation[];
  visibleConnectionIds?: number[];
  showTransitRoutes?: boolean;
  showReservationStats?: boolean;
  onReservationClick?: (reservationId: number) => void;
  pois?: Poi[];
  onPoiClick?: (poi: Poi) => void;
  onViewportChange?: (bbox: { south: number; west: number; north: number; east: number }) => void;
  onMapReady?: (map: null) => void;
}

const RESERVATION_ICONS: Record<AmapTransportType, typeof Plane> = {
  flight: Plane,
  train: Train,
  cruise: Ship,
  car: Car,
  bus: Bus,
  taxi: CarTaxiFront,
  bicycle: Bike,
  ferry: Sailboat,
  transit: TramFront,
  transport_other: Route,
};

function cleanEndpointName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').trim();
}

function reservationEndpointElement(type: AmapTransportType, title: string, label: string | null): HTMLButtonElement {
  const Icon = RESERVATION_ICONS[type];
  const element = document.createElement('button');
  element.type = 'button';
  element.title = title;
  element.setAttribute('aria-label', title);
  element.style.cssText = [
    'display:inline-flex',
    'align-items:center',
    'justify-content:center',
    'gap:4px',
    'min-width:28px',
    'height:28px',
    'padding:0 8px',
    'border-radius:999px',
    'border:2px solid #fff',
    'background:#3b82f6',
    'box-shadow:0 2px 7px rgba(0,0,0,.28)',
    'color:#fff',
    'font:600 11px/1 var(--font-system)',
    'white-space:nowrap',
    'cursor:pointer',
  ].join(';');
  const icon = document.createElement('span');
  icon.style.cssText = 'display:inline-flex;align-items:center;pointer-events:none';
  icon.innerHTML = renderToStaticMarkup(createElement(Icon, { size: 14, color: 'white', strokeWidth: 2.5 }));
  element.appendChild(icon);
  if (label) {
    const text = document.createElement('span');
    text.textContent = label;
    text.style.pointerEvents = 'none';
    element.appendChild(text);
  }
  return element;
}

function validPlace(place: Place): place is Place & { lat: number; lng: number } {
  return place.lat != null && place.lng != null && Number.isFinite(place.lat) && Number.isFinite(place.lng);
}

function locationElement(heading: number | null): HTMLDivElement {
  const element = document.createElement('div');
  element.setAttribute('aria-hidden', 'true');
  element.style.cssText = [
    'width:22px',
    'height:22px',
    'border-radius:999px',
    'background:#3b82f6',
    'border:4px solid #fff',
    'box-shadow:0 2px 10px rgba(0,0,0,.3)',
    'position:relative',
    'box-sizing:border-box',
    'pointer-events:none',
  ].join(';');
  if (heading != null && Number.isFinite(heading)) {
    const arrow = document.createElement('div');
    arrow.style.cssText = [
      'position:absolute',
      'left:3px',
      'top:-14px',
      'width:8px',
      'height:14px',
      'clip-path:polygon(50% 0,100% 100%,50% 72%,0 100%)',
      'background:#3b82f6',
      `transform:rotate(${heading}deg)`,
      'transform-origin:50% 25px',
    ].join(';');
    element.appendChild(arrow);
  }
  return element;
}

function markerElement(
  place: Place & { lat: number; lng: number },
  selected: boolean,
  orderNumbers: number[] | null
): HTMLButtonElement {
  const size = selected ? 42 : 34;
  const element = document.createElement('button');
  element.type = 'button';
  element.title = place.name;
  element.setAttribute('aria-label', place.name);
  element.style.cssText = [
    'position:relative',
    `width:${size}px`,
    `height:${size}px`,
    'border-radius:999px',
    `border:${selected ? 3 : 2}px solid ${selected ? '#111827' : '#ffffff'}`,
    `background:${(place as any).category_color || '#2563eb'}`,
    `box-shadow:${selected ? '0 0 0 3px rgba(17,24,39,.22),0 4px 14px rgba(0,0,0,.3)' : '0 2px 8px rgba(0,0,0,.25)'}`,
    'color:#ffffff',
    'font:700 11px/1 var(--font-system)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:0',
    'cursor:pointer',
    'overflow:visible',
  ].join(';');

  if (place.image_url?.startsWith('data:')) {
    const image = document.createElement('img');
    image.src = place.image_url;
    image.alt = '';
    image.style.cssText = 'width:100%;height:100%;border-radius:999px;object-fit:cover';
    element.appendChild(image);
  } else {
    element.textContent = place.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
  }

  if (orderNumbers?.length) {
    const badge = document.createElement('span');
    badge.textContent = orderNumbers.join(' · ');
    badge.style.cssText = [
      'position:absolute',
      'right:-5px',
      'bottom:-5px',
      'min-width:18px',
      'height:18px',
      'padding:0 4px',
      'border-radius:9px',
      'background:rgba(255,255,255,.96)',
      'border:1px solid rgba(0,0,0,.15)',
      'box-shadow:0 1px 4px rgba(0,0,0,.18)',
      'color:#111827',
      'font:800 9px/18px var(--font-system)',
      'white-space:nowrap',
    ].join(';');
    element.appendChild(badge);
  }
  return element;
}

export const MapViewAmap = memo(function MapViewAmap({
  jsApiKey,
  serviceHost,
  places = [],
  dayPlaces = [],
  route = null,
  selectedPlaceId = null,
  onMarkerClick,
  onMapClick,
  onMapContextMenu = null,
  center = [35.8617, 104.1954],
  zoom = 4,
  fitKey = 0,
  dayOrderMap = {},
  leftWidth = 0,
  rightWidth = 0,
  hasInspector = false,
  hasDayDetail = false,
  reservations = [],
  visibleConnectionIds = [],
  showTransitRoutes = true,
  onReservationClick,
  pois = [],
  onPoiClick,
  onViewportChange,
  onMapReady,
}: Props) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<AMap.Map | null>(null);
  const namespaceRef = useRef<typeof AMap | null>(null);
  const placeMarkersRef = useRef<AMap.Marker[]>([]);
  const poiMarkersRef = useRef<AMap.Marker[]>([]);
  const pathOverlaysRef = useRef<AMap.Polyline[]>([]);
  const reservationMarkersRef = useRef<AMap.Marker[]>([]);
  const reservationPathsRef = useRef<AMap.Polyline[]>([]);
  const locationMarkerRef = useRef<AMap.Marker | null>(null);
  const locationAccuracyRef = useRef<AMap.Circle | null>(null);
  const locationCenteredRef = useRef(false);
  const callbacksRef = useRef({
    onMarkerClick,
    onMapClick,
    onMapContextMenu,
    onViewportChange,
    onMapReady,
    onReservationClick,
  });
  callbacksRef.current = {
    onMarkerClick,
    onMapClick,
    onMapContextMenu,
    onViewportChange,
    onMapReady,
    onReservationClick,
  };
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [centerLat, centerLng] = center;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const showEndpointLabels = useSettingsStore((state) => state.settings.map_booking_labels === true);
  const visibleReservations = useMemo(() => {
    const visibleIds = new Set(visibleConnectionIds);
    return reservations.filter(
      (reservation) => (reservation.type === 'transit' && showTransitRoutes) || visibleIds.has(reservation.id)
    );
  }, [reservations, showTransitRoutes, visibleConnectionIds]);
  const transportRoutes = useTransportRoutes(visibleReservations);
  const {
    position: userPosition,
    mode: trackingMode,
    error: trackingError,
    cycleMode: cycleTrackingMode,
  } = useGeolocation();
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const locationButtonBottom = hasDayDetail
    ? 'calc(var(--bottom-nav-h, 84px) + 20px + var(--day-panel-h, 0px) + 12px)'
    : 'calc(var(--bottom-nav-h, 84px) + 12px)';

  const padding = useMemo(() => {
    const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (mobile) return [40, 20, 40, 20];
    return [60, hasInspector ? 320 : hasDayDetail ? 280 : 60, leftWidth + 40, rightWidth + 40];
  }, [leftWidth, rightWidth, hasInspector, hasDayDetail]);

  const emitPoint = useCallback(
    (lnglat: AMap.LngLat, callback?: (info: { latlng: { lat: number; lng: number } }) => void) => {
      if (!callback) return;
      callback({ latlng: fromAmapLngLat(lnglat) });
    },
    []
  );

  useEffect(() => {
    let disposed = false;
    setLoadError(false);
    setReady(false);
    callbacksRef.current.onMapReady?.(null);
    if (!containerRef.current) return;

    loadAmapJsApi(jsApiKey, serviceHost)
      .then((AMapNs) => {
        if (disposed || !containerRef.current) return;
        namespaceRef.current = AMapNs;
        const map = new AMapNs.Map(containerRef.current, {
          viewMode: '2D',
          center: toAmapPosition(initialCenterRef.current),
          zoom: initialZoomRef.current,
          zooms: [2, 20],
          mapStyle: document.documentElement.classList.contains('dark') ? 'amap://styles/dark' : 'amap://styles/normal',
          rotateEnable: false,
          pitchEnable: false,
        });
        mapRef.current = map;
        (window as any).__trek_amap = map;

        let suppressNextClick = false;
        const emitViewport = () => {
          const bounds = map.getBounds();
          if (bounds) callbacksRef.current.onViewportChange?.(fromAmapBounds(bounds));
        };
        map.on('complete', () => {
          if (disposed) return;
          setReady(true);
          emitViewport();
        });
        map.on('moveend', emitViewport);
        map.on('zoomend', emitViewport);
        map.on('click', (event: { lnglat: AMap.LngLat }) => {
          if (suppressNextClick) {
            suppressNextClick = false;
            return;
          }
          emitPoint(event.lnglat, callbacksRef.current.onMapClick);
        });
        map.on('rightclick', (event: { lnglat: AMap.LngLat; originEvent?: MouseEvent }) => {
          const callback = callbacksRef.current.onMapContextMenu;
          if (!callback) return;
          callback({
            latlng: fromAmapLngLat(event.lnglat),
            originalEvent: event.originEvent || new MouseEvent('contextmenu'),
          });
        });

        const canvas = map.getContainer();
        let longPressTimer: number | null = null;
        let longPressStart: { x: number; y: number } | null = null;
        const cancelLongPress = () => {
          if (longPressTimer !== null) window.clearTimeout(longPressTimer);
          longPressTimer = null;
          longPressStart = null;
        };
        const fireLongPress = (event: TouchEvent) => {
          if (!longPressStart || !callbacksRef.current.onMapContextMenu) return;
          const rect = canvas.getBoundingClientRect();
          const lnglat = map.containerToLngLat(
            new AMapNs.Pixel(longPressStart.x - rect.left, longPressStart.y - rect.top)
          );
          callbacksRef.current.onMapContextMenu({
            latlng: fromAmapLngLat(lnglat),
            originalEvent: event,
          });
          suppressNextClick = true;
          longPressStart = null;
        };
        const onTouchStart = (event: TouchEvent) => {
          suppressNextClick = false;
          if (event.touches.length !== 1) {
            cancelLongPress();
            return;
          }
          const touch = event.touches[0];
          longPressStart = { x: touch.clientX, y: touch.clientY };
          longPressTimer = window.setTimeout(() => fireLongPress(event), 600);
        };
        const onTouchMove = (event: TouchEvent) => {
          const touch = event.touches[0];
          if (
            longPressStart &&
            (!touch || Math.hypot(touch.clientX - longPressStart.x, touch.clientY - longPressStart.y) > 10)
          )
            cancelLongPress();
        };
        canvas.addEventListener('touchstart', onTouchStart, { passive: true });
        canvas.addEventListener('touchmove', onTouchMove, { passive: true });
        canvas.addEventListener('touchend', cancelLongPress);
        canvas.addEventListener('touchcancel', cancelLongPress);

        const originalDestroy = map.destroy.bind(map);
        map.destroy = () => {
          canvas.removeEventListener('touchstart', onTouchStart);
          canvas.removeEventListener('touchmove', onTouchMove);
          canvas.removeEventListener('touchend', cancelLongPress);
          canvas.removeEventListener('touchcancel', cancelLongPress);
          cancelLongPress();
          originalDestroy();
        };
      })
      .catch(() => {
        if (!disposed) setLoadError(true);
      });

    return () => {
      disposed = true;
      placeMarkersRef.current = [];
      poiMarkersRef.current = [];
      pathOverlaysRef.current = [];
      reservationMarkersRef.current = [];
      reservationPathsRef.current = [];
      locationMarkerRef.current = null;
      locationAccuracyRef.current = null;
      locationCenteredRef.current = false;
      try {
        mapRef.current?.destroy();
      } catch {
        /* noop */
      }
      mapRef.current = null;
      namespaceRef.current = null;
      setReady(false);
      callbacksRef.current.onMapReady?.(null);
    };
  }, [emitPoint, jsApiKey, serviceHost]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setZoomAndCenter(zoom, toAmapPosition([centerLat, centerLng]));
  }, [centerLat, centerLng, zoom, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMapNs = namespaceRef.current;
    if (!map || !AMapNs || !ready) return;
    if (placeMarkersRef.current.length) map.remove(placeMarkersRef.current);

    placeMarkersRef.current = places.filter(validPlace).map((place) => {
      const marker = new AMapNs.Marker({
        position: toAmapPosition([place.lat, place.lng]),
        content: markerElement(place, place.id === selectedPlaceId, dayOrderMap[place.id] ?? null),
        anchor: 'center',
        title: place.name,
        zIndex: place.id === selectedPlaceId ? 200 : 100,
      });
      marker.on('click', () => callbacksRef.current.onMarkerClick?.(place.id));
      return marker;
    });
    if (placeMarkersRef.current.length) map.add(placeMarkersRef.current);
    return () => {
      if (placeMarkersRef.current.length) map.remove(placeMarkersRef.current);
      placeMarkersRef.current = [];
    };
  }, [places, selectedPlaceId, dayOrderMap, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMapNs = namespaceRef.current;
    if (!map || !AMapNs || !ready) return;
    if (poiMarkersRef.current.length) map.remove(poiMarkersRef.current);
    poiMarkersRef.current = pois.map((poi) => {
      const content = document.createElement('button');
      content.type = 'button';
      content.title = poi.name;
      content.style.cssText =
        'width:24px;height:24px;border-radius:999px;border:2px solid #fff;background:#f97316;box-shadow:0 1px 5px rgba(0,0,0,.3);cursor:pointer';
      const marker = new AMapNs.Marker({
        position: toAmapPosition([poi.lat, poi.lng]),
        content,
        anchor: 'center',
        title: poi.name,
        zIndex: 150,
      });
      marker.on('click', () => onPoiClick?.(poi));
      return marker;
    });
    if (poiMarkersRef.current.length) map.add(poiMarkersRef.current);
    return () => {
      if (poiMarkersRef.current.length) map.remove(poiMarkersRef.current);
      poiMarkersRef.current = [];
    };
  }, [pois, onPoiClick, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMapNs = namespaceRef.current;
    if (!map || !AMapNs || !ready) return;
    if (pathOverlaysRef.current.length) map.remove(pathOverlaysRef.current);
    const overlays: AMap.Polyline[] = [];
    for (const segment of route || []) {
      if (segment.length < 2) continue;
      overlays.push(
        new AMapNs.Polyline({
          path: toAmapPath(segment),
          strokeColor: '#0a84ff',
          strokeWeight: 6,
          strokeOpacity: 1,
          lineJoin: 'round',
          lineCap: 'round',
          isOutline: true,
          outlineColor: '#0a5cc2',
          borderWeight: 2,
        })
      );
    }
    for (const place of places) {
      if (!place.route_geometry) continue;
      try {
        const path = JSON.parse(place.route_geometry) as [number, number][];
        if (path.length < 2) continue;
        overlays.push(
          new AMapNs.Polyline({
            path: toAmapPath(path),
            strokeColor: (place as any).category_color || '#3b82f6',
            strokeWeight: 4,
            strokeOpacity: 0.75,
            lineJoin: 'round',
            lineCap: 'round',
          })
        );
      } catch {
        /* ignore invalid imported geometry */
      }
    }
    pathOverlaysRef.current = overlays;
    if (overlays.length) map.add(overlays);
    return () => {
      if (pathOverlaysRef.current.length) map.remove(pathOverlaysRef.current);
      pathOverlaysRef.current = [];
    };
  }, [route, places, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMapNs = namespaceRef.current;
    if (!map || !AMapNs || !ready) return;

    if (reservationMarkersRef.current.length) map.remove(reservationMarkersRef.current);
    if (reservationPathsRef.current.length) map.remove(reservationPathsRef.current);

    const markers: AMap.Marker[] = [];
    const paths: AMap.Polyline[] = [];
    const overlays = buildAmapReservationOverlays(visibleReservations, transportRoutes);

    for (const overlay of overlays) {
      for (const line of overlay.lines) {
        paths.push(
          new AMapNs.Polyline({
            path: toAmapPath(line.path),
            strokeColor: line.color,
            strokeWeight: line.weight,
            strokeOpacity: line.opacity,
            strokeStyle: line.dashed ? 'dashed' : 'solid',
            strokeDasharray: line.dashed ? [6, 6] : undefined,
            lineJoin: 'round',
            lineCap: 'round',
            isOutline: line.outline,
            outlineColor: '#ffffff',
            borderWeight: line.outline ? 2 : 0,
            zIndex: 300,
          })
        );
      }

      for (const endpoint of overlay.endpoints) {
        const label = showEndpointLabels ? endpoint.code || cleanEndpointName(endpoint.name) : null;
        const marker = new AMapNs.Marker({
          position: toAmapPosition([endpoint.lat, endpoint.lng]),
          content: reservationEndpointElement(overlay.type, `${endpoint.name} · ${overlay.title}`, label),
          anchor: 'center',
          title: endpoint.name,
          zIndex: 500,
        });
        marker.on('click', () => callbacksRef.current.onReservationClick?.(overlay.id));
        markers.push(marker);
      }
    }

    reservationMarkersRef.current = markers;
    reservationPathsRef.current = paths;
    if (paths.length) map.add(paths);
    if (markers.length) map.add(markers);

    return () => {
      if (reservationMarkersRef.current.length) map.remove(reservationMarkersRef.current);
      if (reservationPathsRef.current.length) map.remove(reservationPathsRef.current);
      reservationMarkersRef.current = [];
      reservationPathsRef.current = [];
    };
  }, [ready, showEndpointLabels, transportRoutes, visibleReservations]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || selectedPlaceId == null) return;
    const selected = places.find((place) => place.id === selectedPlaceId);
    if (selected && validPlace(selected)) map.panTo(toAmapPosition([selected.lat, selected.lng]));
  }, [selectedPlaceId, places, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMapNs = namespaceRef.current;
    if (!map || !AMapNs || !ready) return;

    const removeLocation = () => {
      if (locationMarkerRef.current) map.remove(locationMarkerRef.current);
      if (locationAccuracyRef.current) map.remove(locationAccuracyRef.current);
      locationMarkerRef.current = null;
      locationAccuracyRef.current = null;
      locationCenteredRef.current = false;
    };

    if (trackingMode === 'off' || !userPosition) {
      removeLocation();
      return;
    }

    const position = toAmapPosition([userPosition.lat, userPosition.lng]);
    if (!locationMarkerRef.current) {
      locationMarkerRef.current = new AMapNs.Marker({
        position,
        content: locationElement(userPosition.heading),
        anchor: 'center',
        zIndex: 600,
      });
      map.add(locationMarkerRef.current);
    } else {
      locationMarkerRef.current.setPosition(position);
      locationMarkerRef.current.setContent(locationElement(userPosition.heading));
    }

    if (userPosition.accuracy < 500) {
      if (!locationAccuracyRef.current) {
        locationAccuracyRef.current = new AMapNs.Circle({
          center: position,
          radius: userPosition.accuracy,
          strokeColor: '#3b82f6',
          strokeOpacity: 0.35,
          strokeWeight: 1,
          fillColor: '#3b82f6',
          fillOpacity: 0.12,
          zIndex: 550,
        });
        map.add(locationAccuracyRef.current);
      } else {
        locationAccuracyRef.current.setCenter(position);
        locationAccuracyRef.current.setRadius(userPosition.accuracy);
      }
    } else if (locationAccuracyRef.current) {
      map.remove(locationAccuracyRef.current);
      locationAccuracyRef.current = null;
    }

    if (trackingMode === 'follow') {
      map.setZoomAndCenter(Math.max(map.getZoom(), 16), position);
      locationCenteredRef.current = true;
    } else if (!locationCenteredRef.current) {
      map.setZoomAndCenter(Math.max(map.getZoom(), 15), position);
      locationCenteredRef.current = true;
    }
  }, [ready, trackingMode, userPosition]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const fitPlaces = dayPlaces.length ? dayPlaces : places;
    const ids = new Set(fitPlaces.map((place) => place.id));
    const overlays = placeMarkersRef.current.filter((_, index) => {
      const place = places.filter(validPlace)[index];
      return place && ids.has(place.id);
    });
    if (overlays.length) map.setFitView(overlays, false, padding, 16);
  }, [fitKey, ready, padding, dayPlaces, places]);

  return (
    <div className="relative h-full w-full bg-[#e5e7eb]" data-testid="amap-view">
      <div ref={containerRef} className="h-full w-full" />
      {isMobile && (
        <LocationButton
          mode={trackingMode}
          error={trackingError}
          onClick={cycleTrackingMode}
          bottomOffset={locationButtonBottom}
        />
      )}
      {loadError && (
        <div
          role="alert"
          className="absolute inset-0 flex items-center justify-center bg-slate-100/90 px-6 text-center text-sm text-slate-600"
        >
          {t('settings.mapAmapLoadError')}
        </div>
      )}
    </div>
  );
});
