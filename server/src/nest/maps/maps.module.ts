import { AmapSecurityProxyService } from './amap-security-proxy.service';
import { MapsController } from './maps.controller';
import { MapsService } from './maps.service';
import { AmapMapProvider } from './providers/amap-map.provider';
import { GlobalMapProvider } from './providers/global-map.provider';
import { MapProviderRegistry } from './providers/map-provider.registry';
import { Module } from '@nestjs/common';

/** Maps / geo domain (L3 leaf module). Registered in AppModule. */
@Module({
  controllers: [MapsController],
  providers: [GlobalMapProvider, AmapMapProvider, AmapSecurityProxyService, MapProviderRegistry, MapsService],
})
export class MapsModule {}
