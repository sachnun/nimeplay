import { describe, expect, test } from 'vitest'
import { EASTER_EGG_BADGE, isEasterEggCommand, resolveAnimeBadge } from '@/shared/easter-egg'

describe('isEasterEggCommand', () => {
  test('matches hesoyam ignoring case and surrounding whitespace', () => {
    expect(isEasterEggCommand('hesoyam')).toBe(true)
    expect(isEasterEggCommand('  HeSoYaM  ')).toBe(true)
  })

  test('rejects other queries', () => {
    expect(isEasterEggCommand('')).toBe(false)
    expect(isEasterEggCommand('hesoyam anime')).toBe(false)
    expect(isEasterEggCommand('hesoya')).toBe(false)
  })
})

describe('resolveAnimeBadge', () => {
  test('replaces episode badges while active', () => {
    expect(resolveAnimeBadge('12 Eps', 'episode', true)).toBe(EASTER_EGG_BADGE)
    expect(resolveAnimeBadge('', 'episode', true)).toBe(EASTER_EGG_BADGE)
    expect(resolveAnimeBadge('12 Eps', 'episode', false)).toBe('12 Eps')
  })

  test('keeps relation labels unchanged', () => {
    expect(resolveAnimeBadge('Prequel', 'label', true)).toBe('Prequel')
  })
})
