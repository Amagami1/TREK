import { Injectable } from '@nestjs/common';

const AMAP_REST_ORIGIN = 'https://restapi.amap.com/';
const AMAP_STYLE_ORIGIN = 'https://webapi.amap.com/';
const ALLOWED_PATH = /^(?:v3|v4|v5)\/[A-Za-z0-9/_-]+$/;

export interface AmapProxyResponse {
  status: number;
  contentType: string;
  cacheControl: string | null;
  body: Buffer;
}

function providerError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status });
}

/**
 * Same-origin proxy for AMap JS API service calls.
 *
 * The browser-visible config contains only the Web-platform JS key. The
 * security code stays here and is appended server-side to a fixed AMap origin,
 * following AMap's recommended `serviceHost` deployment. The path whitelist and
 * fixed upstreams make this unsuitable as an open proxy.
 */
@Injectable()
export class AmapSecurityProxyService {
  async request(path: string, originalUrl: string): Promise<AmapProxyResponse> {
    const securityCode = process.env.AMAP_JS_API_SECURITY_CODE?.trim();
    if (!securityCode) {
      throw providerError('AMap JS API security proxy is not configured', 503);
    }

    const normalizedPath = path.replace(/^\/+/, '');
    if (!ALLOWED_PATH.test(normalizedPath) || normalizedPath.includes('..') || normalizedPath.includes('//')) {
      throw providerError('Unsupported AMap service path', 400);
    }

    const origin = normalizedPath.startsWith('v4/map/styles') ? AMAP_STYLE_ORIGIN : AMAP_REST_ORIGIN;
    const upstream = new URL(normalizedPath, origin);
    const incoming = new URL(originalUrl, 'http://trek.local');
    for (const [key, value] of incoming.searchParams) {
      if (key.toLowerCase() !== 'jscode') upstream.searchParams.append(key, value);
    }
    upstream.searchParams.set('jscode', securityCode);

    let response: Response;
    try {
      response = await fetch(upstream, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
        headers: { Accept: '*/*' },
      });
    } catch {
      throw providerError('AMap JS API upstream request failed', 502);
    }

    return {
      status: response.status,
      contentType: response.headers.get('content-type') || 'application/json; charset=utf-8',
      cacheControl: response.headers.get('cache-control'),
      body: Buffer.from(await response.arrayBuffer()),
    };
  }
}
