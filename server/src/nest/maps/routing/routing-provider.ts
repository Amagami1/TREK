import type { MapsRouteRequest, MapsRouteResult } from '@trek/shared';

/**
 * Vendor-neutral route provider. Every coordinate crossing this boundary is
 * WGS-84; providers convert only while talking to their native upstream.
 */
export interface RoutingProvider {
  readonly id: string;
  route(input: MapsRouteRequest): Promise<MapsRouteResult>;
}
