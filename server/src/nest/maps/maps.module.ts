import { AmapSecurityProxyService } from './amap-security-proxy.service';
import { MapsController } from './maps.controller';
import { MapsService } from './maps.service';
import { AmapMapProvider } from './providers/amap-map.provider';
import { GlobalMapProvider } from './providers/global-map.provider';
import { MapProviderRegistry } from './providers/map-provider.registry';
import { AmapRoutingProvider } from './routing/amap-routing.provider';
import { OsrmRoutingProvider } from './routing/osrm-routing.provider';
import { RoutingProviderRegistry } from './routing/routing-provider.registry';
import { Module } from '@nestjs/common';

/** Maps / geo domain (L3 leaf module). Registered in AppModule. */
@Module({
  controllers: [MapsController],
  providers: [
    GlobalMapProvider,
    AmapMapProvider,
    AmapSecurityProxyService,
    MapProviderRegistry,
    OsrmRoutingProvider,
    AmapRoutingProvider,
    RoutingProviderRegistry,
    MapsService,
  ],
})
export class MapsModule {}
