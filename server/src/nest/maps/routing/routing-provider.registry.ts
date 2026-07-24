import { AmapRoutingProvider } from './amap-routing.provider';
import { OsrmRoutingProvider } from './osrm-routing.provider';
import type { RoutingProvider } from './routing-provider';
import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';

export const DEFAULT_ROUTING_PROVIDER = 'osrm';

export function configuredRoutingProviderId(
  raw = process.env.TREK_ROUTING_PROVIDER,
  mapProvider = process.env.TREK_MAPS_PROVIDER,
): string {
  const configured = raw?.trim().toLowerCase();
  if (configured) return configured;
  return mapProvider?.trim().toLowerCase() === 'amap' ? 'amap' : DEFAULT_ROUTING_PROVIDER;
}

@Injectable()
export class RoutingProviderRegistry {
  private readonly providers: Map<string, RoutingProvider>;

  constructor(osrmProvider: OsrmRoutingProvider, @Optional() amapProvider?: AmapRoutingProvider) {
    this.providers = new Map([[osrmProvider.id, osrmProvider]]);
    if (amapProvider) this.providers.set(amapProvider.id, amapProvider);
  }

  configured(): RoutingProvider {
    return this.resolve(configuredRoutingProviderId());
  }

  fallback(primary: RoutingProvider): RoutingProvider | null {
    if (primary.id === DEFAULT_ROUTING_PROVIDER) return null;
    return this.providers.get(DEFAULT_ROUTING_PROVIDER) ?? null;
  }

  resolve(id: string): RoutingProvider {
    const provider = this.providers.get(id);
    if (provider) return provider;
    throw new ServiceUnavailableException(
      `Routing provider "${id}" is not available. Available providers: ${this.ids().join(', ')}`,
    );
  }

  ids(): string[] {
    return [...this.providers.keys()];
  }
}
