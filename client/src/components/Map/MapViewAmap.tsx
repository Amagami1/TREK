/* eslint-disable @typescript-eslint/no-explicit-any */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '../../i18n';
import type { Place } from '../../types';
import { fromAmapBounds, fromAmapLngLat, toAmapPath, toAmapPosition } from './amapCoordinates';
import { loadAmapJsApi } from './amapLoader';
import type { Poi } from './poiCategories';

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
  pois?: Poi[];
  onPoiClick?: (poi: Poi) => void;
  onViewportChange?: (bbox: { south: number; west: number; north: number; east: number }) => void;
  onMapReady?: (map: null) => void;
}

function validPlace(place: Place): place is Place & { lat: number; lng: number } {
  return place.lat != null && place.lng != null && Number.isFinite(place.lat) && Number.isFinite(place.lng);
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
  const callbacksRef = useRef({ onMarkerClick, onMapClick, onMapContextMenu, onViewportChange, onMapReady });
  callbacksRef.current = { onMarkerClick, onMapClick, onMapContextMenu, onViewportChange, onMapReady };
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [centerLat, centerLng] = center;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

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
    if (!map || !ready || selectedPlaceId == null) return;
    const selected = places.find((place) => place.id === selectedPlaceId);
    if (selected && validPlace(selected)) map.panTo(toAmapPosition([selected.lat, selected.lng]));
  }, [selectedPlaceId, places, ready]);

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
