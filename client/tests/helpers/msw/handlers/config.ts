import { http, HttpResponse } from 'msw';

export const configHandlers = [
  http.get('/api/config', () => HttpResponse.json({
    regionProfile: 'global',
    defaultLanguage: 'en',
    languagePriority: 'browser-first',
    timezone: 'UTC',
    defaultCurrency: 'EUR',
    temperatureUnit: 'fahrenheit',
    distanceUnit: 'metric',
    timeFormat: '12h',
    mapCenter: { lat: 48.8566, lng: 2.3522, zoom: 10 },
    dashboardFx: { from: 'EUR', to: 'USD' },
  })),
];
