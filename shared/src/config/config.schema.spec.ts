import { publicConfigSchema } from './config.schema';

import { describe, expect, it } from 'vitest';

describe('publicConfigSchema', () => {
  const valid = {
    regionProfile: 'cn',
    defaultLanguage: 'zh',
    languagePriority: 'instance-first',
    timezone: 'Asia/Shanghai',
    defaultCurrency: 'CNY',
    temperatureUnit: 'celsius',
    distanceUnit: 'metric',
    timeFormat: '24h',
    mapCenter: { lat: 35.8617, lng: 104.1954, zoom: 4 },
    dashboardFx: { from: 'CNY', to: 'USD' },
  } as const;

  it('accepts a complete non-sensitive instance profile', () => {
    expect(publicConfigSchema.parse(valid)).toEqual(valid);
  });

  it('rejects invalid map bounds and currency codes', () => {
    expect(publicConfigSchema.safeParse({ ...valid, defaultCurrency: 'yuan' }).success).toBe(false);
    expect(publicConfigSchema.safeParse({ ...valid, mapCenter: { ...valid.mapCenter, lat: 120 } }).success).toBe(false);
  });
});
