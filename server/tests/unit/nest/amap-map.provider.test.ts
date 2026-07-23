import { AmapMapProvider } from '../../../src/nest/maps/providers/amap-map.provider';
import { gcj02ToWgs84, wgs84ToGcj02 } from '@trek/shared';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function successful(body: Record<string, unknown>): Response {
  return jsonResponse({
    status: '1',
    info: 'OK',
    infocode: '10000',
    ...body,
  });
}

function requestedUrl(fetchMock: ReturnType<typeof vi.fn>, index = 0): URL {
  return new URL(String(fetchMock.mock.calls[index][0]));
}

describe('AmapMapProvider', () => {
  const provider = new AmapMapProvider();

  beforeEach(() => {
    vi.stubEnv('AMAP_WEB_SERVICE_KEY', 'test-amap-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('requires a Web Service API key without making a request', async () => {
    vi.stubEnv('AMAP_WEB_SERVICE_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(provider.search({ userId: 1, query: '故宫' })).rejects.toMatchObject({
      status: 503,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('searches POI 2.0 and normalizes GCJ-02 result coordinates to WGS-84', async () => {
    const gcjPoint = { lat: 39.910226, lng: 116.403714 };
    const fetchMock = vi.fn().mockResolvedValue(
      successful({
        pois: [
          {
            id: 'B000A8UIN8',
            name: '故宫博物院',
            location: `${gcjPoint.lng},${gcjPoint.lat}`,
            pname: '北京市',
            cityname: '北京市',
            adname: '东城区',
            address: '景山前街4号',
            type: '风景名胜;风景名胜相关;旅游景点',
            typecode: '110200',
            business: { rating: '4.9', tel: '010-85007421' },
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.search({
      userId: 1,
      query: '故宫',
      language: 'zh',
    });

    const url = requestedUrl(fetchMock);
    expect(url.origin + url.pathname).toBe('https://restapi.amap.com/v5/place/text');
    expect(url.searchParams.get('key')).toBe('test-amap-key');
    expect(url.searchParams.get('keywords')).toBe('故宫');
    expect(url.searchParams.get('show_fields')).toBe('business');
    expect(result.source).toBe('amap');
    expect(result.places).toHaveLength(1);
    expect(result.places[0]).toMatchObject({
      provider: 'amap',
      provider_place_id: 'amap:B000A8UIN8',
      amap_place_id: 'amap:B000A8UIN8',
      name: '故宫博物院',
      address: '北京市东城区景山前街4号',
      rating: 4.9,
      phone: '010-85007421',
      source: 'amap',
    });
    const wgsPoint = gcj02ToWgs84(gcjPoint);
    expect(result.places[0].lat).toBeCloseTo(wgsPoint.lat, 7);
    expect(result.places[0].lng).toBeCloseTo(wgsPoint.lng, 7);
  });

  it('uses nearby search and converts a WGS-84 location bias to GCJ-02', async () => {
    const wgsPoint = { lat: 39.908823, lng: 116.39747 };
    const fetchMock = vi.fn().mockResolvedValue(successful({ pois: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await provider.search({
      userId: 1,
      query: '咖啡',
      locationBias: { ...wgsPoint, radius: 80_000 },
    });

    const url = requestedUrl(fetchMock);
    const expected = wgs84ToGcj02(wgsPoint);
    const [lng, lat] = (url.searchParams.get('location') ?? '').split(',').map(Number);
    expect(url.pathname).toBe('/v5/place/around');
    expect(lat).toBeCloseTo(expected.lat, 6);
    expect(lng).toBeCloseTo(expected.lng, 6);
    expect(url.searchParams.get('radius')).toBe('50000');
  });

  it('falls back to POI v3 for free keys without v5 privileges', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: '0',
          info: 'INSUFFICIENT_PRIVILEGES',
          infocode: '10012',
        }),
      )
      .mockResolvedValueOnce(
        successful({
          pois: [
            {
              id: 'B000A8UIN8',
              name: '故宫博物院',
              location: '116.397029,39.917839',
              pname: '北京市',
              cityname: '北京市',
              adname: '东城区',
              address: '景山前街4号',
              tel: '4009501925',
              type: '风景名胜;风景名胜;世界遗产',
              typecode: '110201',
              biz_ext: {
                rating: '4.9',
                opentime2: '周二至周日 08:30-17:00',
              },
            },
          ],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.search({
      userId: 1,
      query: '故宫',
      language: 'zh',
    });

    expect(requestedUrl(fetchMock, 0).pathname).toBe('/v5/place/text');
    const fallbackUrl = requestedUrl(fetchMock, 1);
    expect(fallbackUrl.pathname).toBe('/v3/place/text');
    expect(fallbackUrl.searchParams.get('extensions')).toBe('all');
    expect(fallbackUrl.searchParams.get('offset')).toBe('20');
    expect(result.places[0]).toMatchObject({
      provider_place_id: 'amap:B000A8UIN8',
      name: '故宫博物院',
      rating: 4.9,
      phone: '4009501925',
    });
  });

  it('returns five POI input tips with provider-scoped place IDs', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      successful({
        tips: [
          {
            id: 'B001',
            name: '上海博物馆',
            district: '上海市黄浦区',
            address: '人民大道201号',
            location: '121.475,31.228',
          },
          { id: [], name: '行政区域提示', district: '上海市' },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.autocomplete({
      userId: 1,
      input: '上海博物',
      language: 'zh',
    });

    const url = requestedUrl(fetchMock);
    expect(url.pathname).toBe('/v3/assistant/inputtips');
    expect(url.searchParams.get('datatype')).toBe('poi');
    expect(result).toEqual({
      source: 'amap',
      suggestions: [
        {
          placeId: 'amap:B001',
          mainText: '上海博物馆',
          secondaryText: '上海市黄浦区人民大道201号',
        },
      ],
    });
  });

  it('loads POI details and strips the provider prefix before the request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      successful({
        pois: [
          {
            id: 'B001',
            name: '上海博物馆',
            location: '121.475,31.228',
            pname: '上海市',
            cityname: '上海市',
            adname: '黄浦区',
            address: '人民大道201号',
            type: '科教文化服务;博物馆;博物馆',
            business: {
              rating: '4.8',
              tel: '021-63723500',
              opentime_week: '周二至周日 09:00-17:00',
              tag: '综合博物馆',
            },
            photos: [{ title: '正门', url: 'https://example.com/photo.jpg' }],
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.details({
      userId: 1,
      placeId: 'amap:B001',
      language: 'zh',
      expanded: true,
    });

    const url = requestedUrl(fetchMock);
    expect(url.pathname).toBe('/v5/place/detail');
    expect(url.searchParams.get('id')).toBe('B001');
    expect(url.searchParams.get('show_fields')).toBe('business,navi,photos');
    expect(result.place).toMatchObject({
      provider_place_id: 'amap:B001',
      name: '上海博物馆',
      phone: '021-63723500',
      opening_hours: ['周二至周日 09:00-17:00'],
      summary: '综合博物馆',
      photos: [{ title: '正门', url: 'https://example.com/photo.jpg' }],
      source: 'amap',
    });
  });

  it('falls back to POI v3 details and maps legacy opening hours', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: '0',
          info: 'INSUFFICIENT_PRIVILEGES',
          infocode: '10012',
        }),
      )
      .mockResolvedValueOnce(
        successful({
          pois: [
            {
              id: 'B000A8UIN8',
              name: '故宫博物院',
              location: '116.397029,39.917839',
              pname: '北京市',
              cityname: '北京市',
              adname: '东城区',
              address: '景山前街4号',
              tel: '4009501925',
              biz_ext: {
                rating: '4.9',
                opentime2: '周二至周日 08:30-17:00',
              },
              photos: [{ title: '春季', url: 'https://example.com/palace.jpg' }],
            },
          ],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.details({
      userId: 1,
      placeId: 'amap:B000A8UIN8',
      language: 'zh',
      expanded: true,
    });

    expect(requestedUrl(fetchMock, 0).pathname).toBe('/v5/place/detail');
    const fallbackUrl = requestedUrl(fetchMock, 1);
    expect(fallbackUrl.pathname).toBe('/v3/place/detail');
    expect(fallbackUrl.searchParams.get('id')).toBe('B000A8UIN8');
    expect(fallbackUrl.searchParams.get('extensions')).toBe('all');
    expect(result.place).toMatchObject({
      provider_place_id: 'amap:B000A8UIN8',
      name: '故宫博物院',
      rating: 4.9,
      phone: '4009501925',
      opening_hours: ['周二至周日 08:30-17:00'],
      photos: [{ title: '春季', url: 'https://example.com/palace.jpg' }],
    });
  });

  it('reverse geocodes using GCJ-02 while returning the stable TREK envelope', async () => {
    const wgsPoint = { lat: 31.230416, lng: 121.473701 };
    const fetchMock = vi.fn().mockResolvedValue(
      successful({
        regeocode: {
          formatted_address: '上海市黄浦区人民大道',
          pois: [{ name: '上海人民广场' }],
          addressComponent: {},
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await provider.reverse({ point: wgsPoint, language: 'zh' });

    const expected = wgs84ToGcj02(wgsPoint);
    const url = requestedUrl(fetchMock);
    const [lng, lat] = (url.searchParams.get('location') ?? '').split(',').map(Number);
    expect(url.pathname).toBe('/v3/geocode/regeo');
    expect(lat).toBeCloseTo(expected.lat, 6);
    expect(lng).toBeCloseTo(expected.lng, 6);
    expect(result).toEqual({
      name: '上海人民广场',
      address: '上海市黄浦区人民大道',
    });
  });

  it('maps free-tier quota errors to 429 without exposing the key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: '0',
        info: 'DAILY_QUERY_OVER_LIMIT',
        infocode: '10003',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const request = provider.search({ userId: 1, query: '故宫' });
    await expect(request).rejects.toMatchObject({ status: 429 });
    await expect(request).rejects.not.toThrow(/test-amap-key/);
  });

  it('maps a JS-API/Web-Service key mismatch to a configuration error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          status: '0',
          info: 'USERKEY_PLAT_NOMATCH',
          infocode: '10009',
        }),
      ),
    );

    await expect(provider.search({ userId: 1, query: '故宫' })).rejects.toMatchObject({
      status: 503,
    });
  });

  it('turns transport failures into a stable upstream error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('socket reset')));

    await expect(provider.search({ userId: 1, query: '故宫' })).rejects.toMatchObject({
      status: 502,
      message: 'AMap Web Service API is unreachable',
    });
  });
});
