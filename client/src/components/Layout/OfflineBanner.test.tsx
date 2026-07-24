import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { render } from '../../../tests/helpers/render'
import OfflineBanner from './OfflineBanner'

vi.mock('../../sync/mutationQueue', () => ({
  mutationQueue: {
    pendingCount: vi.fn(),
    failedCount: vi.fn(),
    conflictCount: vi.fn(),
  },
}))

const connectivity = vi.hoisted(() => ({
  value: {
    state: 'checking' as 'checking' | 'online' | 'offline' | 'proxy-wall',
    quality: 'checking' as 'checking' | 'online' | 'slow' | 'offline' | 'proxy-wall',
    latencyMs: null as number | null,
  },
}))

vi.mock('../../hooks/useConnectivity', () => ({
  useConnectivity: () => connectivity.value,
}))

import { mutationQueue } from '../../sync/mutationQueue'
import { _resetNetworkMode } from '../../sync/networkMode'

const pendingCount = mutationQueue.pendingCount as ReturnType<typeof vi.fn>
const failedCount = mutationQueue.failedCount as ReturnType<typeof vi.fn>
const conflictCount = mutationQueue.conflictCount as ReturnType<typeof vi.fn>

afterEach(() => {
  vi.clearAllMocks()
  _resetNetworkMode()
  connectivity.value = { state: 'checking', quality: 'checking', latencyMs: null }
  Object.defineProperty(navigator, 'onLine', { value: true, writable: true, configurable: true })
})

describe('OfflineBanner (B3 surface)', () => {
  it('shows the failed pill when failedCount > 0 while online', async () => {
    pendingCount.mockResolvedValue(0)
    failedCount.mockResolvedValue(2)
    conflictCount.mockResolvedValue(0)

    render(<OfflineBanner />)

    expect(await screen.findByText(/failed to sync: 2/i)).toBeInTheDocument()
  })

  it('shows the conflict pill when conflicts exist while online', async () => {
    pendingCount.mockResolvedValue(0)
    failedCount.mockResolvedValue(0)
    conflictCount.mockResolvedValue(3)

    render(<OfflineBanner />)

    expect(await screen.findByText(/conflicts: 3/i)).toBeInTheDocument()
  })

  it('stays hidden when online with nothing pending, failed or conflicting', async () => {
    pendingCount.mockResolvedValue(0)
    failedCount.mockResolvedValue(0)
    conflictCount.mockResolvedValue(0)

    const { container } = render(<OfflineBanner />)
    // Give the async poll a tick to resolve.
    await waitFor(() => expect(failedCount).toHaveBeenCalled())
    expect(container.querySelector('[role="status"]')).toBeNull()
  })

  it('shows a server-unavailable state when the health probe is offline', async () => {
    connectivity.value = { state: 'offline', quality: 'offline', latencyMs: null }
    pendingCount.mockResolvedValue(0)
    failedCount.mockResolvedValue(0)
    conflictCount.mockResolvedValue(0)

    render(<OfflineBanner />)

    expect(await screen.findByText('settings.offline.banner.serverUnavailable')).toBeInTheDocument()
  })

  it('shows a weak-network state when the health probe reports slow connectivity', async () => {
    connectivity.value = { state: 'online', quality: 'slow', latencyMs: 1_240 }
    pendingCount.mockResolvedValue(0)
    failedCount.mockResolvedValue(0)
    conflictCount.mockResolvedValue(0)

    render(<OfflineBanner />)

    expect(await screen.findByText('settings.offline.banner.slow')).toBeInTheDocument()
  })
})
