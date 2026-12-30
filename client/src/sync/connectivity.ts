const PROBE_INTERVAL_MS = 30_000
const PROBE_TIMEOUT_MS = 1_500

// Three distinct outcomes so callers can tell a genuine offline (the request
// never reached a server — never tear down offline infrastructure) apart from an
// edge-proxy auth wall (CF Access / Pangolin intercept /api — a top-level reload
// is needed so the proxy can run its auth flow).
export type ProbeState = 'online' | 'offline' | 'proxy-wall'

let reachable = true
const listeners = new Set<(v: boolean) => void>()
type Warning = 'slow' | 'serverUnavailable' | 'proxyWall' | null
let lastWarning: Warning = null
let latestProbe = 0
const warningListeners = new Set<() => void>()

function setWarning(warning: Warning): void {
  if (warning === lastWarning) return
  lastWarning = warning
  warningListeners.forEach(fn => fn())
}

export function getConnectivityWarning(): Warning { return lastWarning }
export function subscribeConnectivityWarning(fn: () => void): () => void {
  warningListeners.add(fn)
  return () => warningListeners.delete(fn)
}

function setReachable(v: boolean): void {
  if (reachable === v) return
  reachable = v
  listeners.forEach(fn => fn(v))
}

async function probe(): Promise<ProbeState> {
  const current = ++latestProbe
  const finish = (state: ProbeState, warning: Warning): ProbeState => {
    if (current === latestProbe) {
      setWarning(warning)
      setReachable(state === 'online')
    }
    return state
  }
  if (!navigator.onLine) return finish('offline', null)
  const started = performance.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS)
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      // Surface a cross-origin auth redirect (CF Access) as an opaque redirect
      // instead of letting it throw — that's a positive proxy signal, not offline.
      redirect: 'manual',
      signal: ctrl.signal,
    })
    if (res.type === 'opaqueredirect') return finish('proxy-wall', 'proxyWall')
    if (res.status >= 500) return finish('offline', 'serverUnavailable')
    const ct = res.headers.get('content-type') || ''
    if (res.ok && ct.includes('application/json')) {
      const { connection } = navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }
      const weak = connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
        || performance.now() - started >= 1_000
      return finish('online', weak ? 'slow' : null)
    }
    // A real HTTP response that isn't our health JSON (e.g. Pangolin's HTML 200
    // auth wall, or an edge 401/403) means the proxy is reachable but gating us.
    return finish('proxy-wall', 'proxyWall')
  } catch {
    // fetch threw → the request never completed: genuinely offline (or the server
    // is down). Must NOT be treated as a proxy wall — that would unregister the SW.
    return finish('offline', navigator.onLine ? 'serverUnavailable' : null)
  } finally {
    clearTimeout(timer)
  }
}

export function startConnectivityProbe(): void {
  void probe()
  setInterval(() => { void probe() }, PROBE_INTERVAL_MS)
  window.addEventListener('online', () => { void probe() })
  window.addEventListener('offline', () => {
    latestProbe += 1
    setWarning(null)
    setReachable(false)
  })
}

export function isReachable(): boolean { return reachable }
export function probeNow(): Promise<ProbeState> { return probe() }
export function onChange(fn: (v: boolean) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
