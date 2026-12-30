import type { User } from '../../types';
import { CurrentUser } from '../auth-core/current-user.decorator';
import { JwtAuthGuard } from '../auth-core/jwt-auth.guard';
import { DomainError } from '../common/domain-error';
import { RateLimitService } from '../common/rate-limit.service';
import { ResponseContract } from '../common/response-contract';
import { PlacesProviderSelector } from './places-provider.selector';
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { amapRouteRequestSchema, amapRouteResultSchema, isOutsideChina } from '@trek/shared';

import { createZodDto } from 'nestjs-zod';

class AmapRouteDto extends createZodDto(amapRouteRequestSchema) {}

@Controller('api/maps')
@UseGuards(JwtAuthGuard)
export class AmapRoutingController {
  constructor(
    private readonly places: PlacesProviderSelector,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post('amap-route')
  @HttpCode(200)
  @ResponseContract(amapRouteResultSchema)
  async route(@CurrentUser() user: User, @Body() input: AmapRouteDto) {
    if (input.waypoints.some(({ lat, lng }) => isOutsideChina(lat, lng))) {
      throw new DomainError(422, 'Amap routing is available only for destinations within its China coverage');
    }
    const provider = await this.places.amapForRouting(user.id);
    if (!provider) throw new DomainError(503, 'Amap Web Service key is not configured');
    const now = Date.now();
    const allowed = await this.rateLimit.check('amap-route', String(user.id), 16, 60_000, now);
    const withinInstallation =
      allowed && (await this.rateLimit.check('amap-route-installation', 'all', 48, 60_000, now));
    if (!withinInstallation) throw new DomainError(429, 'Too many Amap routing requests');
    try {
      return await provider.route(input);
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      throw new DomainError(status === 429 ? 429 : 502, 'Amap could not calculate this route');
    }
  }
}
