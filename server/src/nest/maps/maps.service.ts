import { getPlacePhoto, resolveGoogleMapsUrl, searchOverpassPois } from '../../services/mapsService';
import { serveFilePath } from '../../services/placePhotoCache';
import { DatabaseService } from '../database/database.service';
import { AmapSecurityProxyService, type AmapProxyResponse } from './amap-security-proxy.service';
import { GlobalMapProvider } from './providers/global-map.provider';
import { MapProviderRegistry } from './providers/map-provider.registry';
import { OsrmRoutingProvider } from './routing/osrm-routing.provider';
import { RoutingProviderRegistry } from './routing/routing-provider.registry';
import { Injectable } from '@nestjs/common';
import type {
  MapsSearchResult,
  MapsAutocompleteResult,
  MapsPlaceDetailsResult,
  MapsPlacePhotoResult,
  MapsReverseResult,
  MapsResolveUrlResult,
  MapsRouteRequest,
  MapsRouteResult,
} from '@trek/shared';

type LocationBias = { low: { lat: number; lng: number }; high: { lat: number; lng: number } };

/**
 * Thin Nest wrapper around the existing maps service. All geocoding, the
 * provider fan-out (Nominatim/Overpass/Google) and — importantly — the SSRF
 * guard live in mapsService and are reused unchanged, so behaviour and the
 * outbound-URL protection are identical.
 *
 * The per-endpoint kill-switches are settings reads the legacy route does
 * inline; they're encapsulated here as `*Disabled()` helpers over the same
 * `app_settings` rows.
 */
@Injectable()
export class MapsService {
  private readonly providerRegistry: MapProviderRegistry;
  private readonly routingRegistry: RoutingProviderRegistry;

  constructor(
    private readonly database: DatabaseService,
    providerRegistry?: MapProviderRegistry,
    routingRegistry?: RoutingProviderRegistry,
    private readonly amapSecurityProxy: AmapSecurityProxyService = new AmapSecurityProxyService(),
  ) {
    this.providerRegistry = providerRegistry ?? new MapProviderRegistry(new GlobalMapProvider());
    this.routingRegistry = routingRegistry ?? new RoutingProviderRegistry(new OsrmRoutingProvider());
  }

  private isSettingDisabled(key: string): boolean {
    const row = this.database.get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key);
    return row?.value === 'false';
  }

  autocompleteDisabled(): boolean {
    return this.isSettingDisabled('places_autocomplete_enabled');
  }

  detailsDisabled(): boolean {
    return this.isSettingDisabled('places_details_enabled');
  }

  photosDisabled(): boolean {
    return this.isSettingDisabled('places_photos_enabled');
  }

  search(
    userId: number,
    query: string,
    lang?: string,
    locationBias?: { lat: number; lng: number; radius?: number },
  ): Promise<MapsSearchResult> {
    return this.providerRegistry.configured().search({ userId, query, language: lang, locationBias });
  }

  autocomplete(
    userId: number,
    input: string,
    lang?: string,
    locationBias?: LocationBias,
  ): Promise<MapsAutocompleteResult> {
    return this.providerRegistry.configured().autocomplete({ userId, input, language: lang, locationBias });
  }

  details(userId: number, placeId: string, lang?: string): Promise<MapsPlaceDetailsResult> {
    return this.providerRegistry.configured().details({ userId, placeId, language: lang });
  }

  detailsExpanded(
    userId: number,
    placeId: string,
    lang: string | undefined,
    refresh: boolean,
  ): Promise<MapsPlaceDetailsResult> {
    return this.providerRegistry.configured().details({ userId, placeId, language: lang, expanded: true, refresh });
  }

  photo(userId: number, placeId: string, lat: number, lng: number, name?: string): Promise<MapsPlacePhotoResult> {
    return getPlacePhoto(userId, placeId, lat, lng, name) as Promise<MapsPlacePhotoResult>;
  }

  photoBytesPath(placeId: string): string | null {
    return serveFilePath(placeId);
  }

  reverse(lat: string, lng: string, lang?: string): Promise<MapsReverseResult> {
    return this.providerRegistry.configured().reverse({
      point: { lat: Number(lat), lng: Number(lng) },
      language: lang,
    });
  }

  resolveUrl(url: string): Promise<MapsResolveUrlResult> {
    return resolveGoogleMapsUrl(url) as Promise<MapsResolveUrlResult>;
  }

  async route(input: MapsRouteRequest): Promise<MapsRouteResult> {
    const primary = this.routingRegistry.configured();
    try {
      return await primary.route(input);
    } catch (error) {
      const status = (error as { status?: number } | null)?.status ?? 500;
      const fallback = this.routingRegistry.fallback(primary);
      if (!fallback || input.profile === 'transit' || status < 429) throw error;
      const result = await fallback.route(input);
      return { ...result, fallback: true };
    }
  }

  proxyAmapJsApi(path: string, originalUrl: string): Promise<AmapProxyResponse> {
    return this.amapSecurityProxy.request(path, originalUrl);
  }

  // OSM-only POI search by category within a viewport bbox (never calls Google).
  pois(category: string, bbox: { south: number; west: number; north: number; east: number }) {
    return searchOverpassPois(category, bbox);
  }
}
