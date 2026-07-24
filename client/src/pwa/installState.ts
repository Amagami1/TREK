import { useSyncExternalStore } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface InstallSnapshot {
  installed: boolean
  canPrompt: boolean
  ios: boolean
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let snapshot = readSnapshot()
const listeners = new Set<() => void>()
const serverSnapshot: InstallSnapshot = { installed: false, canPrompt: false, ios: false }

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true
}

function readSnapshot(): InstallSnapshot {
  return {
    installed: isStandalone(),
    canPrompt: deferredPrompt !== null,
    ios: isIosDevice(),
  }
}

function publish(): void {
  snapshot = readSnapshot()
  listeners.forEach((listener) => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    publish()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    publish()
  })
}

export function usePwaInstall(): InstallSnapshot & {
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
} {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot,
    () => serverSnapshot
  )

  return { ...current, install: promptPwaInstall }
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = deferredPrompt
  if (!prompt) return 'unavailable'
  await prompt.prompt()
  const choice = await prompt.userChoice
  deferredPrompt = null
  publish()
  return choice.outcome
}

export function _resetPwaInstallForTests(): void {
  deferredPrompt = null
  publish()
}
