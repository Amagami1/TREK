import { DEFAULT_APPEARANCE, type PublicConfig } from '@trek/shared';
import { create } from 'zustand';
import { settingsApi } from '../api/client';
import { resolveInitialLanguage } from '../i18n/initialLanguage';
import { SUPPORTED_LANGUAGE_CODES } from '../i18n/supportedLanguages';
import type { Settings } from '../types';
import { getApiErrorMessage } from '../types';

interface SettingsState {
  settings: Settings;
  instanceConfig: PublicConfig | null;
  isLoaded: boolean;
  hasLoadedUserSettings: boolean;

  loadSettings: () => Promise<void>;
  applyInstanceDefaults: (config: PublicConfig, browserLanguage?: string | null) => void;
  updateSetting: (key: keyof Settings, value: Settings[keyof Settings]) => Promise<void>;
  setLanguageLocal: (lang: string) => void;
  setLanguageTransient: (lang: string) => void;
  updateSettings: (settingsObj: Partial<Settings>) => Promise<void>;
}

// Returns true when the user has explicitly chosen a language (persisted in localStorage).
// Use this instead of reading localStorage directly so the key stays encapsulated here.
export const hasStoredLanguage = (): boolean =>
  typeof localStorage !== 'undefined' && !!localStorage.getItem('app_language');

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: {
    map_tile_url: '',
    default_lat: 48.8566,
    default_lng: 2.3522,
    default_zoom: 10,
    dark_mode: false,
    default_currency: 'USD',
    language: localStorage.getItem('app_language') || 'en',
    temperature_unit: 'fahrenheit',
    distance_unit: 'metric',
    time_format: '12h',
    show_place_description: false,
    optimize_from_accommodation: true,
    map_provider: 'leaflet',
    map_poi_pill_enabled: true,
    mapbox_access_token: '',
    mapbox_style: 'mapbox://styles/mapbox/standard',
    maplibre_style: '',
    mapbox_3d_enabled: true,
    mapbox_quality_mode: false,
    dashboard_fx_from: 'EUR',
    dashboard_fx_to: 'USD',
    appearance: DEFAULT_APPEARANCE,
    // dashboard_timezones is intentionally left unset so the widget can tell "never
    // chosen" (fall back to home + defaults) from an explicitly emptied list.
  },
  instanceConfig: null,
  isLoaded: false,
  hasLoadedUserSettings: false,

  loadSettings: async () => {
    try {
      const data = await settingsApi.get();
      set((state) => ({
        settings: { ...state.settings, ...data.settings },
        isLoaded: true,
        hasLoadedUserSettings: true,
      }));
    } catch (err: unknown) {
      set({ isLoaded: true });
      console.error('Failed to load settings:', err);
    }
  },

  applyInstanceDefaults: (config, browserLanguage = null) => {
    // A slower public-config response must never overwrite authenticated user
    // settings that have already loaded. It still has to retain the instance
    // capabilities (for example the AMap browser key and proxy status), which
    // are not part of the per-user settings response.
    if (get().hasLoadedUserSettings) {
      set({ instanceConfig: config });
      return;
    }

    const language = resolveInitialLanguage({
      storedLanguage: typeof localStorage !== 'undefined' ? localStorage.getItem('app_language') : null,
      browserLanguage,
      instanceLanguage: config.defaultLanguage,
      priority: config.languagePriority,
    });
    set((state) => ({
      instanceConfig: config,
      settings: {
        ...state.settings,
        language,
        default_currency: config.defaultCurrency,
        temperature_unit: config.temperatureUnit,
        distance_unit: config.distanceUnit,
        time_format: config.timeFormat,
        default_lat: config.mapCenter.lat,
        default_lng: config.mapCenter.lng,
        default_zoom: config.mapCenter.zoom,
        map_provider: config.mapDisplay.renderer,
        dashboard_fx_from: config.dashboardFx.from,
        dashboard_fx_to: config.dashboardFx.to,
      },
    }));
  },

  updateSetting: async (key: keyof Settings, value: Settings[keyof Settings]) => {
    set((state) => ({
      settings: { ...state.settings, [key]: value },
    }));
    if (key === 'language') localStorage.setItem('app_language', value as string);
    try {
      await settingsApi.set(key, value);
    } catch (err: unknown) {
      console.error('Failed to save setting:', err);
      throw new Error(getApiErrorMessage(err, 'Error saving setting'));
    }
  },

  setLanguageLocal: (lang: string) => {
    localStorage.setItem('app_language', lang);
    set((state) => ({ settings: { ...state.settings, language: lang } }));
  },

  // Applies a language for the current session without persisting to localStorage.
  // Used for automatic detection (browser/server default) — only explicit user
  // choices via the UI should be persisted.
  setLanguageTransient: (lang: string) => {
    if (!SUPPORTED_LANGUAGE_CODES.includes(lang)) return;
    set((state) => ({ settings: { ...state.settings, language: lang } }));
  },

  updateSettings: async (settingsObj: Partial<Settings>) => {
    set((state) => ({
      settings: { ...state.settings, ...settingsObj },
    }));
    try {
      await settingsApi.setBulk(settingsObj);
    } catch (err: unknown) {
      console.error('Failed to save settings:', err);
      throw new Error(getApiErrorMessage(err, 'Error saving settings'));
    }
  },
}));
