import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  EASTER_EGG_BADGE,
  EASTER_EGG_CURSE_CHANCE,
  EASTER_EGG_CURSE_CHANCE_HORROR,
  EASTER_EGG_PLACEHOLDER,
  SEARCH_PLACEHOLDER,
  activateEasterEgg,
  curseChanceForGenre,
  isCursedAnime,
  isEasterEggCommand,
  pickSearchPlaceholder,
  resetEasterEgg,
  resolveAnimeBadge,
  resolveAnimeUnaffected,
  rollEasterEggCurse,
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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('rollEasterEggCurse', () => {
  test('triggers below 5% chance', () => {
    expect(rollEasterEggCurse(() => 0)).toBe(true)
    expect(rollEasterEggCurse(() => 0.049)).toBe(true)
  })

  test('does not trigger from 5% chance onward', () => {
    expect(rollEasterEggCurse(() => 0.05)).toBe(false)
    expect(rollEasterEggCurse(() => 0.999)).toBe(false)
  })

  test('uses a 60% chance for the horror genre', () => {
    const chance = EASTER_EGG_CURSE_CHANCE_HORROR
    expect(chance).toBe(0.6)
    expect(rollEasterEggCurse(() => 0.599, chance)).toBe(true)
    expect(rollEasterEggCurse(() => 0.6, chance)).toBe(false)
  })
})

describe('curseChanceForGenre', () => {
  test('raises the chance to 60% for horror', () => {
    expect(curseChanceForGenre('horror')).toBe(EASTER_EGG_CURSE_CHANCE_HORROR)
    expect(curseChanceForGenre(' Horror ')).toBe(EASTER_EGG_CURSE_CHANCE_HORROR)
  })

  test('keeps the default chance for other or missing genres', () => {
    expect(curseChanceForGenre('action')).toBe(EASTER_EGG_CURSE_CHANCE)
    expect(curseChanceForGenre()).toBe(EASTER_EGG_CURSE_CHANCE)
  })
})

describe('curse selection', () => {
  test('marks at most one anime unaffected when the curse triggers', () => {
    vi.stubGlobal('window', { location: { pathname: '/' } })
    activateEasterEgg(undefined, () => 0.01)
    expect(resolveAnimeUnaffected(900001)).toBe(true)
    expect(resolveAnimeUnaffected(900002)).toBe(false)
    expect(resolveAnimeUnaffected(900001)).toBe(true)
    expect(resolveAnimeUnaffected(900003)).toBe(false)
    expect(isCursedAnime(900001)).toBe(true)
    expect(isCursedAnime(900002)).toBe(false)
    resetEasterEgg('/anime/900001')
    expect(isCursedAnime(900001)).toBe(true)
    resetEasterEgg('/')
    expect(isCursedAnime(900001)).toBe(false)
  })

  test('leaves all anime affected when the curse does not trigger', () => {
    vi.stubGlobal('window', { location: { pathname: '/' } })
    activateEasterEgg(undefined, () => 0.05)
    expect(resolveAnimeUnaffected(900004)).toBe(false)
    expect(resolveAnimeUnaffected(900005)).toBe(false)
    expect(isCursedAnime(900004)).toBe(false)
    resetEasterEgg('/elsewhere')
  })

  test('triggers more often when hesoyam is searched from horror', () => {
    vi.stubGlobal('window', { location: { pathname: '/horror' } })
    activateEasterEgg('horror', () => 0.5)
    expect(resolveAnimeUnaffected(900006)).toBe(true)
    expect(isCursedAnime(900006)).toBe(true)
    resetEasterEgg('/anime/900006')
    expect(isCursedAnime(900006)).toBe(true)
    resetEasterEgg('/')
    expect(isCursedAnime(900006)).toBe(false)
  })

  test('keeps the default chance outside horror', () => {
    vi.stubGlobal('window', { location: { pathname: '/action' } })
    activateEasterEgg('action', () => 0.5)
    expect(resolveAnimeUnaffected(900007)).toBe(false)
    expect(isCursedAnime(900007)).toBe(false)
    resetEasterEgg('/elsewhere')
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
