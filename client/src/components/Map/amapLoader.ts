import { load } from '@amap/amap-jsapi-loader';
import '@amap/amap-jsapi-types';

declare global {
  interface Window {
    _AMapSecurityConfig?: {
      serviceHost?: string;
    };
  }
}

let loadPromise: Promise<typeof AMap> | null = null;
let activeConfig: string | null = null;

/**
 * Load AMap JS API once per page. The security code never reaches this module:
 * AMap service calls go to TREK's same-origin `serviceHost`, which appends the
 * server-only code before forwarding to the fixed AMap upstream.
 */
export function loadAmapJsApi(jsApiKey: string, serviceHost: string): Promise<typeof AMap> {
  const config = `${jsApiKey}\n${serviceHost}`;
  if (loadPromise && activeConfig === config) return loadPromise;
  if (loadPromise && activeConfig !== config) {
    return Promise.reject(new Error('AMap JS API was already loaded with different configuration'));
  }

  window._AMapSecurityConfig = { serviceHost };
  activeConfig = config;
  loadPromise = load({
    key: jsApiKey,
    version: '2.0',
  }) as Promise<typeof AMap>;
  return loadPromise;
}

export function resetAmapLoaderForTests(): void {
  loadPromise = null;
  activeConfig = null;
  if (typeof window !== 'undefined') delete window._AMapSecurityConfig;
}
