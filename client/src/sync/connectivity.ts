const PROBE_INTERVAL_MS = 30_000
const PROBE_TIMEOUT_MS = 1_500

// Three distinct outcomes so callers can tell a genuine offline (the request
// never reached a server — never tear down offline infrastructure) apart from an
// edge-proxy auth wall (CF Access / Pangolin intercept /api — a top-level reload
// is needed so the proxy can run its auth flow).
export type ProbeState = 'online' | 'offline' | 'proxy-wall'
export type ConnectionQuality = 'checking' | 'online' | 'slow' | 'offline' | 'proxy-wall'

export interface ConnectivitySnapshot {
  state: ProbeState | 'checking'
  quality: ConnectionQuality
  latencyMs: number | null
}

let reachable = true
const listeners = new Set<(v: boolean) => void>()
const snapshotListeners = new Set<() => void>()
let snapshot: ConnectivitySnapshot = {
  state: 'checking',
  quality: 'checking',
  latencyMs: null,
}

interface NetworkInformationLike extends EventTarget {
  effectiveType?: string
  saveData?: boolean
}

function networkInformation(): NetworkInformationLike | undefined {
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection
}

function isConstrainedConnection(latencyMs: number): boolean {
  const connection = networkInformation()
  return connection?.saveData === true
    || connection?.effectiveType === 'slow-2g'
    || connection?.effectiveType === '2g'
    || latencyMs >= 1_000
}

function setSnapshot(state: ProbeState, latencyMs: number | null): void {
  const quality: ConnectionQuality = state === 'online'
    ? isConstrainedConnection(latencyMs ?? 0) ? 'slow' : 'online'
    : state
  if (
    snapshot.state === state
    && snapshot.quality === quality
    && snapshot.latencyMs === latencyMs
  ) return
  snapshot = { state, quality, latencyMs }
  snapshotListeners.forEach(fn => fn())
}

function setReachable(v: boolean): void {
  if (reachable === v) return
  reachable = v
  listeners.forEach(fn => fn(v))
}

async function probe(): Promise<ProbeState> {
  if (!navigator.onLine) {
    setReachable(false)
    setSnapshot('offline', null)
    return 'offline'
  }
  const startedAt = performance.now()
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS)
    const res = await fetch('/api/health', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      // Surface a cross-origin auth redirect (CF Access) as an opaque redirect
      // instead of letting it throw — that's a positive proxy signal, not offline.
      redirect: 'manual',
      signal: ctrl.signal,
    })
    clearTimeout(t)
    const latencyMs = Math.round(performance.now() - startedAt)
    if (res.type === 'opaqueredirect') {
      setReachable(false)
      setSnapshot('proxy-wall', latencyMs)
      return 'proxy-wall'
    }
    const ct = res.headers.get('content-type') || ''
    if (res.ok && ct.includes('application/json')) {
      setReachable(true)
      setSnapshot('online', latencyMs)
      return 'online'
    }
    // A real HTTP response that isn't our health JSON (e.g. Pangolin's HTML 200
    // auth wall, or an edge 401/403) means the proxy is reachable but gating us.
    setReachable(false)
    setSnapshot('proxy-wall', latencyMs)
    return 'proxy-wall'
  } catch {
    // fetch threw → the request never completed: genuinely offline (or the server
    // is down). Must NOT be treated as a proxy wall — that would unregister the SW.
    setReachable(false)
    setSnapshot('offline', Math.round(performance.now() - startedAt))
    return 'offline'
  }
}

export function startConnectivityProbe(): void {
  void probe()
  setInterval(() => { void probe() }, PROBE_INTERVAL_MS)
  window.addEventListener('online', () => { void probe() })
  window.addEventListener('offline', () => {
    setReachable(false)
    setSnapshot('offline', null)
  })
  networkInformation()?.addEventListener('change', () => { void probe() })
}

export function isReachable(): boolean { return reachable }
export function probeNow(): Promise<ProbeState> { return probe() }
export function getConnectivitySnapshot(): ConnectivitySnapshot { return snapshot }
export function onConnectivityChange(fn: () => void): () => void {
  snapshotListeners.add(fn)
  return () => snapshotListeners.delete(fn)
}
export function onChange(fn: (v: boolean) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Reset module state — test helper only. */
export function _resetConnectivity(): void {
  reachable = true
  snapshot = { state: 'checking', quality: 'checking', latencyMs: null }
  listeners.clear()
  snapshotListeners.clear()
}
