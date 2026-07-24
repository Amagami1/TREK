import { useSyncExternalStore } from 'react';
import { getConnectivitySnapshot, onConnectivityChange, type ConnectivitySnapshot } from '../sync/connectivity';

const SERVER_SNAPSHOT: ConnectivitySnapshot = {
  state: 'checking',
  quality: 'checking',
  latencyMs: null,
};

/** React binding for the server reachability and connection-quality probe. */
export function useConnectivity(): ConnectivitySnapshot {
  return useSyncExternalStore(onConnectivityChange, getConnectivitySnapshot, () => SERVER_SNAPSHOT);
}
