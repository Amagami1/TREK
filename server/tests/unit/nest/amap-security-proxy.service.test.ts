import { AmapSecurityProxyService } from '../../../src/nest/maps/amap-security-proxy.service';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('AmapSecurityProxyService', () => {
  const originalSecurityCode = process.env.AMAP_JS_API_SECURITY_CODE;

  beforeEach(() => {
    process.env.AMAP_JS_API_SECURITY_CODE = 'server-secret';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"status":"1"}', {
          status: 200,
          headers: {
            'content-type': 'application/json',
            'cache-control': 'public, max-age=60',
          },
        }),
      ),
    );
  });

  afterEach(() => {
    if (originalSecurityCode === undefined) delete process.env.AMAP_JS_API_SECURITY_CODE;
    else process.env.AMAP_JS_API_SECURITY_CODE = originalSecurityCode;
    vi.unstubAllGlobals();
  });

  it('forwards to a fixed AMap origin and replaces a caller-supplied jscode', async () => {
    const result = await new AmapSecurityProxyService().request(
      'v3/geocode/regeo',
      '/api/maps/amap-service/_AMapService/v3/geocode/regeo?key=public-key&jscode=attacker',
    );

    expect(result.status).toBe(200);
    expect(result.body.toString()).toBe('{"status":"1"}');
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toContain('https://restapi.amap.com/v3/geocode/regeo');
    expect(String(url)).toContain('key=public-key');
    expect(String(url)).toContain('jscode=server-secret');
    expect(String(url)).not.toContain('attacker');
    expect(init).toMatchObject({ method: 'GET', redirect: 'error' });
  });

  it('routes custom-map styles to webapi.amap.com', async () => {
    await new AmapSecurityProxyService().request(
      'v4/map/styles',
      '/api/maps/amap-service/_AMapService/v4/map/styles?key=public-key',
    );
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain('https://webapi.amap.com/v4/map/styles');
  });

  it('rejects traversal and unsupported paths before fetch', async () => {
    await expect(
      new AmapSecurityProxyService().request('../private', '/api/maps/amap-service/_AMapService/../private'),
    ).rejects.toMatchObject({ message: 'Unsupported AMap service path', status: 400 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns a configuration error without the server-only security code', async () => {
    delete process.env.AMAP_JS_API_SECURITY_CODE;
    await expect(
      new AmapSecurityProxyService().request(
        'v3/geocode/regeo',
        '/api/maps/amap-service/_AMapService/v3/geocode/regeo',
      ),
    ).rejects.toMatchObject({
      message: 'AMap JS API security proxy is not configured',
      status: 503,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('maps upstream network failures without leaking the URL or security code', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('network down'));
    await expect(
      new AmapSecurityProxyService().request(
        'v3/geocode/regeo',
        '/api/maps/amap-service/_AMapService/v3/geocode/regeo?key=public-key',
      ),
    ).rejects.toMatchObject({
      message: 'AMap JS API upstream request failed',
      status: 502,
    });
  });
});
