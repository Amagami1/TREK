import { describe, expect, it } from 'vitest'

import { resolveInitialLanguage } from './initialLanguage'

describe('resolveInitialLanguage', () => {
  it('always keeps an explicit stored choice', () => {
    expect(resolveInitialLanguage({
      storedLanguage: 'ja',
      browserLanguage: 'en',
      instanceLanguage: 'zh',
      priority: 'instance-first',
    })).toBe('ja')
  })

  it('uses the instance language first for the China profile', () => {
    expect(resolveInitialLanguage({
      browserLanguage: 'en',
      instanceLanguage: 'zh',
      priority: 'instance-first',
    })).toBe('zh')
  })

  it('keeps browser-first behavior for global instances', () => {
    expect(resolveInitialLanguage({
      browserLanguage: 'de',
      instanceLanguage: 'en',
      priority: 'browser-first',
    })).toBe('de')
  })

  it('ignores unsupported candidates', () => {
    expect(resolveInitialLanguage({
      browserLanguage: 'xx',
      instanceLanguage: 'zh',
    })).toBe('zh')
  })
})
