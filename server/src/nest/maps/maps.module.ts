import { Module } from '@nestjs/common';
import { MapsController } from './maps.controller';
import { MapsService } from './maps.service';
import { GlobalMapProvider } from './providers/global-map.provider';
import { MapProviderRegistry } from './providers/map-provider.registry';

/** Maps / geo domain (L3 leaf module). Registered in AppModule. */
@Module({
  controllers: [MapsController],
  providers: [GlobalMapProvider, MapProviderRegistry, MapsService],
})
export class MapsModule {}
