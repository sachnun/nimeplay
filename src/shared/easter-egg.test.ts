import { describe, expect, test } from 'vitest'
import {
  EASTER_EGG_BADGE,
  EASTER_EGG_PLACEHOLDER,
  SEARCH_PLACEHOLDER,
  isEasterEggCommand,
  pickSearchPlaceholder,
  resolveAnimeBadge,
} from '@/shared/easter-egg'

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

describe('pickSearchPlaceholder', () => {
  test('uses easter egg placeholder below 20% chance', () => {
    expect(pickSearchPlaceholder(() => 0)).toBe(EASTER_EGG_PLACEHOLDER)
    expect(pickSearchPlaceholder(() => 0.199)).toBe(EASTER_EGG_PLACEHOLDER)
  })

  test('uses default placeholder from 20% chance onward', () => {
    expect(pickSearchPlaceholder(() => 0.2)).toBe(SEARCH_PLACEHOLDER)
    expect(pickSearchPlaceholder(() => 0.999)).toBe(SEARCH_PLACEHOLDER)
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
