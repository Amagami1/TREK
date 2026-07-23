import type { PublicConfig, RegionProfile } from '@trek/shared';
import { SUPPORTED_LANGUAGE_CODES } from '@trek/shared';

type Warn = (message: string) => void;

const PROFILE_DEFAULTS: Record<RegionProfile, PublicConfig> = {
  global: {
    regionProfile: 'global',
    defaultLanguage: 'en',
    languagePriority: 'browser-first',
    timezone: 'UTC',
    defaultCurrency: 'EUR',
    temperatureUnit: 'fahrenheit',
    distanceUnit: 'metric',
    timeFormat: '12h',
    mapCenter: { lat: 48.8566, lng: 2.3522, zoom: 10 },
    mapDisplay: {
      renderer: 'leaflet',
      amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
    },
    dashboardFx: { from: 'EUR', to: 'USD' },
  },
  cn: {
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
      renderer: 'leaflet',
      amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
    },
    dashboardFx: { from: 'CNY', to: 'USD' },
  },
};

const AMAP_SERVICE_HOST = '/api/maps/amap-service/_AMapService';

function warnInvalid(warn: Warn, name: string, value: string, fallback: unknown): void {
  warn(`${name}="${value}" is invalid. Falling back to ${JSON.stringify(fallback)}.`);
}

function readEnum<T extends string>(
  env: NodeJS.ProcessEnv,
  name: string,
  allowed: readonly T[],
  fallback: T,
  warn: Warn,
): T {
  const raw = env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  if ((allowed as readonly string[]).includes(raw)) return raw as T;
  warnInvalid(warn, name, raw, fallback);
  return fallback;
}

function readCurrency(env: NodeJS.ProcessEnv, name: string, fallback: string, warn: Warn): string {
  const raw = env[name]?.trim().toUpperCase();
  if (!raw) return fallback;
  if (/^[A-Z]{3}$/.test(raw)) return raw;
  warnInvalid(warn, name, raw, fallback);
  return fallback;
}

function readNumber(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
  warn: Warn,
): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= min && parsed <= max) return parsed;
  warnInvalid(warn, name, raw, fallback);
  return fallback;
}

function readTimezone(env: NodeJS.ProcessEnv, fallback: string, warn: Warn): string {
  const raw = env.TZ?.trim();
  if (!raw) return fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: raw }).format();
    return raw;
  } catch {
    warnInvalid(warn, 'TZ', raw, fallback);
    return fallback;
  }
}

function readLanguage(env: NodeJS.ProcessEnv, fallback: string, warn: Warn): string {
  const raw = env.DEFAULT_LANGUAGE?.trim();
  if (!raw) return fallback;
  const supported = SUPPORTED_LANGUAGE_CODES.find((code) => code.toLowerCase() === raw.toLowerCase());
  if (supported) return supported;
  warnInvalid(warn, 'DEFAULT_LANGUAGE', raw, fallback);
  return fallback;
}

function resolveMapDisplay(
  env: NodeJS.ProcessEnv,
  regionProfile: RegionProfile,
  warn: Warn,
): PublicConfig['mapDisplay'] {
  const fallbackRenderer =
    regionProfile === 'cn' && env.TREK_MAPS_PROVIDER?.trim().toLowerCase() === 'amap' ? 'amap' : 'leaflet';
  const renderer = readEnum(env, 'TREK_MAP_RENDERER', ['leaflet', 'amap'] as const, fallbackRenderer, warn);
  if (renderer !== 'amap') {
    return {
      renderer,
      amap: { status: 'disabled', jsApiKey: null, serviceHost: null },
    };
  }

  const jsApiKey = env.AMAP_JS_API_KEY?.trim() || null;
  const securityCode = env.AMAP_JS_API_SECURITY_CODE?.trim() || null;
  const status = !jsApiKey ? 'missing-key' : !securityCode ? 'missing-security-code' : 'ready';
  return {
    renderer,
    amap: {
      status,
      jsApiKey: status === 'ready' ? jsApiKey : null,
      serviceHost: status === 'ready' ? AMAP_SERVICE_HOST : null,
    },
  };
}

export function resolveInstanceDefaults(env: NodeJS.ProcessEnv = process.env, warn: Warn = console.warn): PublicConfig {
  const rawRegion = env.TREK_REGION?.trim().toLowerCase();
  let regionProfile: RegionProfile = 'global';
  if (rawRegion === 'cn') regionProfile = 'cn';
  else if (rawRegion && rawRegion !== 'global') warnInvalid(warn, 'TREK_REGION', rawRegion, 'global');

  const profile = PROFILE_DEFAULTS[regionProfile];
  return {
    regionProfile,
    defaultLanguage: readLanguage(env, profile.defaultLanguage, warn),
    languagePriority: readEnum(
      env,
      'DEFAULT_LANGUAGE_PRIORITY',
      ['browser-first', 'instance-first'] as const,
      profile.languagePriority,
      warn,
    ),
    timezone: readTimezone(env, profile.timezone, warn),
    defaultCurrency: readCurrency(env, 'DEFAULT_CURRENCY', profile.defaultCurrency, warn),
    temperatureUnit: readEnum(
      env,
      'DEFAULT_TEMPERATURE_UNIT',
      ['fahrenheit', 'celsius'] as const,
      profile.temperatureUnit,
      warn,
    ),
    distanceUnit: readEnum(env, 'DEFAULT_DISTANCE_UNIT', ['metric', 'imperial'] as const, profile.distanceUnit, warn),
    timeFormat: readEnum(env, 'DEFAULT_TIME_FORMAT', ['12h', '24h'] as const, profile.timeFormat, warn),
    mapCenter: {
      lat: readNumber(env, 'DEFAULT_MAP_LAT', profile.mapCenter.lat, -90, 90, warn),
      lng: readNumber(env, 'DEFAULT_MAP_LNG', profile.mapCenter.lng, -180, 180, warn),
      zoom: readNumber(env, 'DEFAULT_MAP_ZOOM', profile.mapCenter.zoom, 0, 22, warn),
    },
    mapDisplay: resolveMapDisplay(env, regionProfile, warn),
    dashboardFx: {
      from: readCurrency(env, 'DEFAULT_FX_FROM', profile.dashboardFx.from, warn),
      to: readCurrency(env, 'DEFAULT_FX_TO', profile.dashboardFx.to, warn),
    },
  };
}

export const INSTANCE_DEFAULTS = resolveInstanceDefaults();

/** Region defaults are merged server-side only for the China profile. Keeping
 * the global profile out of this merge preserves the legacy /api/settings
 * response shape while the browser still receives global bootstrap defaults.
 */
export const REGION_USER_DEFAULTS: Record<string, unknown> =
  INSTANCE_DEFAULTS.regionProfile === 'cn'
    ? {
        language: INSTANCE_DEFAULTS.defaultLanguage,
        temperature_unit: INSTANCE_DEFAULTS.temperatureUnit,
        distance_unit: INSTANCE_DEFAULTS.distanceUnit,
        time_format: INSTANCE_DEFAULTS.timeFormat,
        default_currency: INSTANCE_DEFAULTS.defaultCurrency,
        default_lat: INSTANCE_DEFAULTS.mapCenter.lat,
        default_lng: INSTANCE_DEFAULTS.mapCenter.lng,
        default_zoom: INSTANCE_DEFAULTS.mapCenter.zoom,
        map_provider: INSTANCE_DEFAULTS.mapDisplay.renderer === 'amap' ? 'amap' : 'leaflet',
        dashboard_fx_from: INSTANCE_DEFAULTS.dashboardFx.from,
        dashboard_fx_to: INSTANCE_DEFAULTS.dashboardFx.to,
      }
    : {};
