import { describe, expect, test } from 'vitest'
import { animePath, canNavigateBack, episodePath } from '@/shared/navigation'

describe('route paths', () => {
  test('builds anime detail and episode paths', () => {
    expect(animePath(52991)).toBe('/anime/52991')
    expect(episodePath(52991, 3)).toBe('/anime/52991/3')
  })
})

describe('canNavigateBack', () => {
  const origin = 'https://nimeplay.web.id'
  const base = { history: { length: 2 }, location: { origin } }

  test('prefers the navigation api when available', () => {
    expect(
      canNavigateBack({
        ...base,
        history: { length: 5 },
        document: { referrer: '' },
        navigation: { canGoBack: false },
      }),
    ).toBe(false)
    expect(
      canNavigateBack({
        ...base,
        history: { length: 1 },
        document: { referrer: '' },
        navigation: { canGoBack: true },
      }),
    ).toBe(true)
  })

  test('falls back to same-origin history only', () => {
    expect(canNavigateBack({ ...base, history: { length: 1 }, document: { referrer: `${origin}/` } })).toBe(false)
    expect(canNavigateBack({ ...base, document: { referrer: `${origin}/` } })).toBe(true)
    expect(canNavigateBack({ ...base, document: { referrer: 'https://www.google.com/' } })).toBe(false)
    expect(canNavigateBack({ ...base, document: { referrer: '' } })).toBe(false)
  })
})
