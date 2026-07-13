import type { LanguagePriority } from '@trek/shared'

import { SUPPORTED_LANGUAGE_CODES } from './supportedLanguages'

function supported(value: string | null | undefined): string | null {
  if (!value) return null
  return SUPPORTED_LANGUAGE_CODES.find(code => code.toLowerCase() === value.toLowerCase()) ?? null
}

export interface InitialLanguageOptions {
  storedLanguage?: string | null
  browserLanguage?: string | null
  instanceLanguage?: string | null
  priority?: LanguagePriority
}

/** Resolve the first-session language without persisting an automatic choice. */
export function resolveInitialLanguage({
  storedLanguage,
  browserLanguage,
  instanceLanguage,
  priority = 'browser-first',
}: InitialLanguageOptions): string {
  const stored = supported(storedLanguage)
  if (stored) return stored

  const browser = supported(browserLanguage)
  const instance = supported(instanceLanguage)
  return priority === 'instance-first'
    ? (instance ?? browser ?? 'en')
    : (browser ?? instance ?? 'en')
}
