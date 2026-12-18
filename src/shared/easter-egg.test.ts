import { describe, expect, test } from 'vitest'
import {
  EASTER_EGG_BADGE,
  EASTER_EGG_PLACEHOLDER,
  SEARCH_PLACEHOLDER,
  isCursedAnime,
  isEasterEggCommand,
  pickSearchPlaceholder,
  resolveAnimeBadge,
  resolveAnimeUnaffected,
  rollEasterEggUnaffected,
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

describe('rollEasterEggUnaffected', () => {
  test('marks anime unaffected below 5% chance', () => {
    expect(rollEasterEggUnaffected(() => 0)).toBe(true)
    expect(rollEasterEggUnaffected(() => 0.049)).toBe(true)
  })

  test('marks anime affected from 5% chance onward', () => {
    expect(rollEasterEggUnaffected(() => 0.05)).toBe(false)
    expect(rollEasterEggUnaffected(() => 0.999)).toBe(false)
  })
})

describe('resolveAnimeUnaffected', () => {
  test('keeps the same roll for an anime', () => {
    let calls = 0
    const random = () => {
      calls += 1
      return 0.01
    }
    expect(resolveAnimeUnaffected(900001, random)).toBe(true)
    expect(resolveAnimeUnaffected(900001, random)).toBe(true)
    expect(calls).toBe(1)
    expect(isCursedAnime(900001)).toBe(true)
  })

  test('keeps affected anime uncursed', () => {
    expect(resolveAnimeUnaffected(900002, () => 0.5)).toBe(false)
    expect(isCursedAnime(900002)).toBe(false)
  })
})

describe('resolveAnimeBadge', () => {
  test('replaces episode badges while active', () => {
    expect(resolveAnimeBadge('12 Eps', 'episode', true)).toBe(EASTER_EGG_BADGE)
    expect(resolveAnimeBadge('', 'episode', true)).toBe(EASTER_EGG_BADGE)
    expect(resolveAnimeBadge('12 Eps', 'episode', false)).toBe('12 Eps')
  })

  test('keeps episode badges for unaffected anime', () => {
    expect(resolveAnimeBadge('12 Eps', 'episode', true, true)).toBe('12 Eps')
    expect(resolveAnimeBadge('', 'episode', true, true)).toBe('')
  })

  test('keeps relation labels unchanged', () => {
    expect(resolveAnimeBadge('Prequel', 'label', true)).toBe('Prequel')
  })
})
