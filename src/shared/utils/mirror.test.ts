import { describe, expect, test } from 'vitest'
import { sourcePriority } from '@/shared/utils/mirror'

describe('sourcePriority', () => {
  test('ranks known groups by order', () => {
    expect(sourcePriority('animeverse')).toBe(0)
    expect(sourcePriority('odcdn')).toBe(1)
    expect(sourcePriority('filedon')).toBe(2)
    expect(sourcePriority('sokuja')).toBe(3)
    expect(sourcePriority('blogs')).toBe(4)
    expect(sourcePriority('nekoclouds')).toBe(5)
    expect(sourcePriority('vidhide')).toBe(6)
    expect(sourcePriority('odstream')).toBe(7)
    expect(sourcePriority('pixeldrain')).toBe(8)
    expect(sourcePriority('mega')).toBe(12)
    expect(sourcePriority('hydrax')).toBe(13)
  })

  test('matches substrings and ignores case and padding', () => {
    expect(sourcePriority('  AnimeVerse  ')).toBe(0)
    expect(sourcePriority('cdn.pixeldrain.com')).toBe(8)
    expect(sourcePriority('MY-MEGA-HOST')).toBe(12)
  })

  test('returns the group count for unknown sources', () => {
    expect(sourcePriority('unknown-host')).toBe(14)
    expect(sourcePriority('')).toBe(14)
  })
})
