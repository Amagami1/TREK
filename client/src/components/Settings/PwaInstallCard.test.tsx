import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from '../../../tests/helpers/render'
import {
  _resetPwaInstallForTests,
  type BeforeInstallPromptEvent,
} from '../../pwa/installState'
import PwaInstallCard from './PwaInstallCard'

afterEach(() => {
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: false })
  act(() => _resetPwaInstallForTests())
})

describe('PwaInstallCard', () => {
  it('uses the captured browser install prompt from the settings entry', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined)
    const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent
    event.prompt = prompt
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' })
    act(() => window.dispatchEvent(event))

    render(<PwaInstallCard />)
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }))

    await waitFor(() => expect(prompt).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument())
  })

  it('shows the installed state in standalone mode', () => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    act(() => window.dispatchEvent(new Event('appinstalled')))

    render(<PwaInstallCard />)
    expect(screen.getByText('TREK is installed on this device')).toBeInTheDocument()
    expect(screen.getByText('Installed')).toBeInTheDocument()
  })
})
