import { describe, expect, it } from 'vitest';
import { buildReservation } from '../../../tests/helpers/factories';
import { buildAmapReservationOverlays } from './reservationsAmap';

function carReservation() {
  return buildReservation({
    id: 9,
    type: 'car',
    status: 'confirmed',
    endpoints: [
      {
        role: 'from',
        sequence: 0,
        name: 'A',
        code: null,
        lat: 39.9,
        lng: 116.3,
        timezone: null,
        local_time: null,
        local_date: null,
      },
      {
        role: 'to',
        sequence: 1,
        name: 'B',
        code: null,
        lat: 39.95,
        lng: 116.45,
        timezone: null,
        local_time: null,
        local_date: null,
      },
    ],
  });
}

describe('buildAmapReservationOverlays', () => {
  it('uses routed road geometry when it is available', () => {
    const road: [number, number][] = [
      [39.9, 116.3],
      [39.92, 116.36],
      [39.95, 116.45],
    ];
    const [overlay] = buildAmapReservationOverlays([carReservation()], new Map([[9, road]]));

    expect(overlay.lines[0].path).toEqual(road);
    expect(overlay.endpoints).toHaveLength(2);
  });

  it('falls back to endpoint geometry and styles pending bookings as dashed', () => {
    const reservation = carReservation();
    reservation.status = 'pending';
    const [overlay] = buildAmapReservationOverlays([reservation]);

    expect(overlay.lines[0].path).toEqual([
      [39.9, 116.3],
      [39.95, 116.45],
    ]);
    expect(overlay.lines[0].dashed).toBe(true);
  });

  it('ignores non-transport reservations and incomplete endpoints', () => {
    const hotel = buildReservation({ id: 10, type: 'hotel' });
    const incomplete = carReservation();
    incomplete.endpoints = incomplete.endpoints?.slice(0, 1);

    expect(buildAmapReservationOverlays([hotel, incomplete])).toEqual([]);
  });
});
