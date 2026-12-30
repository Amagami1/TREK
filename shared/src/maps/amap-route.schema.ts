import { z } from 'zod';

export const amapRouteProfiles = ['driving', 'walking', 'cycling', 'transit'] as const;
export type AmapRouteProfile = (typeof amapRouteProfiles)[number];
export const AMAP_ROUTE_MAX_WAYPOINTS = 18;

export function matchAmapRouteProfile(key: string | null | undefined): AmapRouteProfile | undefined {
  return amapRouteProfiles.find((profile) => key === 'amap:' + profile);
}

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
export const amapRouteRequestSchema = z.object({
  profile: z.enum(amapRouteProfiles),
  waypoints: z
    .array(z.object({ lat: latitude, lng: longitude }))
    .min(2)
    .max(AMAP_ROUTE_MAX_WAYPOINTS),
});
export type AmapRouteRequest = z.infer<typeof amapRouteRequestSchema>;

const measurement = z.number().nonnegative();
const distanceAndDuration = z.object({ distance: measurement, duration: measurement });
export interface AmapRouteResult {
  coordinates: [number, number][];
  distance: number;
  duration: number;
  legs: Array<{ distance: number; duration: number }>;
}
export const amapRouteResultSchema: z.ZodType<AmapRouteResult> = distanceAndDuration.extend({
  coordinates: z.array(z.tuple([latitude, longitude]).transform(([lat, lng]): [number, number] => [lat, lng])).min(2),
  legs: z
    .array(distanceAndDuration)
    .min(1)
    .max(AMAP_ROUTE_MAX_WAYPOINTS - 1),
});
