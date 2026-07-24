import type { Reservation, ReservationEndpoint } from '../../types';
import { geodesicArcs } from './flightGeodesy';
import { getTransitMapSegments } from './transitGeometry';

export type AmapTransportType =
  | 'flight'
  | 'train'
  | 'cruise'
  | 'car'
  | 'bus'
  | 'taxi'
  | 'bicycle'
  | 'ferry'
  | 'transit'
  | 'transport_other';

const TRANSPORT_TYPES = new Set<AmapTransportType>([
  'flight',
  'train',
  'cruise',
  'car',
  'bus',
  'taxi',
  'bicycle',
  'ferry',
  'transit',
  'transport_other',
]);

const GEODESIC_TYPES = new Set<AmapTransportType>(['flight', 'cruise', 'ferry']);

export interface AmapReservationLine {
  path: [number, number][];
  color: string;
  opacity: number;
  weight: number;
  dashed: boolean;
  outline: boolean;
}

export interface AmapReservationOverlayData {
  id: number;
  title: string;
  type: AmapTransportType;
  endpoints: ReservationEndpoint[];
  lines: AmapReservationLine[];
}

function orderedEndpoints(reservation: Reservation): ReservationEndpoint[] {
  return (reservation.endpoints || [])
    .filter(
      (endpoint) =>
        (endpoint.role === 'from' || endpoint.role === 'to' || endpoint.role === 'stop') &&
        Number.isFinite(endpoint.lat) &&
        Number.isFinite(endpoint.lng)
    )
    .slice()
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
}

/**
 * Build renderer-neutral WGS-84 overlay data for the AMap canvas.
 *
 * Conversion to GCJ-02 deliberately stays in MapViewAmap at the final drawing
 * boundary, matching the rest of TREK's provider contract.
 */
export function buildAmapReservationOverlays(
  reservations: Reservation[],
  roadRoutes: Map<number, [number, number][]> = new Map()
): AmapReservationOverlayData[] {
  const overlays: AmapReservationOverlayData[] = [];

  for (const reservation of reservations) {
    if (!TRANSPORT_TYPES.has(reservation.type as AmapTransportType)) continue;
    const type = reservation.type as AmapTransportType;
    const endpoints = orderedEndpoints(reservation);
    if (endpoints.length < 2) continue;

    const transitSegments = type === 'transit' ? getTransitMapSegments(reservation) : [];
    const lines: AmapReservationLine[] = [];

    if (transitSegments.length > 0) {
      for (const segment of transitSegments) {
        lines.push({
          path: segment.coords,
          color: segment.walk ? '#64748b' : segment.color || '#7c3aed',
          opacity: segment.walk ? 0.8 : 0.95,
          weight: segment.walk ? 3 : 3.5,
          dashed: segment.walk,
          outline: !segment.walk,
        });
      }
    } else {
      const road = roadRoutes.get(reservation.id);
      const paths: [number, number][][] =
        road && road.length >= 2
          ? [road]
          : endpoints.slice(0, -1).flatMap((endpoint, index) => {
              const next = endpoints[index + 1];
              if (!next) return [];
              return GEODESIC_TYPES.has(type)
                ? geodesicArcs([endpoint.lat, endpoint.lng], [next.lat, next.lng], false)
                : [
                    [
                      [endpoint.lat, endpoint.lng],
                      [next.lat, next.lng],
                    ],
                  ];
            });

      for (const path of paths) {
        if (path.length < 2) continue;
        lines.push({
          path,
          color: '#3b82f6',
          opacity: reservation.status === 'confirmed' ? 0.75 : 0.55,
          weight: 2.5,
          dashed: reservation.status !== 'confirmed',
          outline: false,
        });
      }
    }

    overlays.push({
      id: reservation.id,
      title: reservation.title,
      type,
      endpoints,
      lines,
    });
  }

  return overlays;
}
