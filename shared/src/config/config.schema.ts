import { z } from 'zod';

/**
 * Public config contract — the unauthenticated /api/config endpoint.
 *
 * Only non-sensitive instance defaults belong here. Provider credentials and
 * other secrets must stay on authenticated, server-side surfaces.
 */
export const regionProfileSchema = z.enum(['global', 'cn']);
export const languagePrioritySchema = z.enum(['browser-first', 'instance-first']);
export const mapRendererSchema = z.enum(['leaflet', 'amap']);
export const amapDisplayStatusSchema = z.enum(['disabled', 'ready', 'missing-key', 'missing-security-code']);

export const publicConfigSchema = z.object({
  regionProfile: regionProfileSchema,
  defaultLanguage: z.string(),
  languagePriority: languagePrioritySchema,
  timezone: z.string(),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/),
  temperatureUnit: z.enum(['fahrenheit', 'celsius']),
  distanceUnit: z.enum(['metric', 'imperial']),
  timeFormat: z.enum(['12h', '24h']),
  mapCenter: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    zoom: z.number().min(0).max(22),
  }),
  mapDisplay: z.object({
    renderer: mapRendererSchema,
    amap: z.object({
      status: amapDisplayStatusSchema,
      jsApiKey: z.string().min(1).nullable(),
      serviceHost: z.string().startsWith('/').nullable(),
    }),
  }),
  dashboardFx: z.object({
    from: z.string().regex(/^[A-Z]{3}$/),
    to: z.string().regex(/^[A-Z]{3}$/),
  }),
});
export type RegionProfile = z.infer<typeof regionProfileSchema>;
export type LanguagePriority = z.infer<typeof languagePrioritySchema>;
export type MapRenderer = z.infer<typeof mapRendererSchema>;
export type AmapDisplayStatus = z.infer<typeof amapDisplayStatusSchema>;
export type PublicConfig = z.infer<typeof publicConfigSchema>;
