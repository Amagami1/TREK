import { AmapMapProvider } from './amap-map.provider';
import { GlobalMapProvider } from './global-map.provider';
import type { MapProvider } from './map-provider';
import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';

export const DEFAULT_MAP_PROVIDER = 'global';

export function configuredMapProviderId(raw = process.env.TREK_MAPS_PROVIDER): string {
  return raw?.trim().toLowerCase() || DEFAULT_MAP_PROVIDER;
}

@Injectable()
export class MapProviderRegistry {
  private readonly providers: Map<string, MapProvider>;

  constructor(globalProvider: GlobalMapProvider, @Optional() amapProvider?: AmapMapProvider) {
    this.providers = new Map([[globalProvider.id, globalProvider]]);
    if (amapProvider) this.providers.set(amapProvider.id, amapProvider);
  }

  configured(): MapProvider {
    return this.resolve(configuredMapProviderId());
  }

  resolve(id: string): MapProvider {
    const provider = this.providers.get(id);
    if (provider) return provider;
    throw new ServiceUnavailableException(
      `Map provider "${id}" is not available. Available providers: ${this.ids().join(', ')}`,
    );
  }

  ids(): string[] {
    return [...this.providers.keys()];
  }
}
