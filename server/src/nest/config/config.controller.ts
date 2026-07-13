import { Controller, Get } from '@nestjs/common';
import type { PublicConfig } from '@trek/shared';
import { INSTANCE_DEFAULTS } from '../../config/instanceDefaults';

/**
 * /api/config — public (unauthenticated) bootstrap config.
 *
 * No auth guard. The response contains only validated, non-sensitive bootstrap
 * defaults and never provider credentials or other stored secrets.
 */
@Controller('api/config')
export class ConfigController {
  @Get()
  getConfig(): PublicConfig {
    return INSTANCE_DEFAULTS;
  }
}
