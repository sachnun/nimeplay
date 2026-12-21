import { describe, expect, test } from 'vitest'
import { formatDay, formatSeason } from '@/modules/catalog/catalog-format'

describe('formatSeason', () => {
  test('title cases the season and appends the year', () => {
    expect(formatSeason('winter', 2024)).toBe('Winter 2024')
    expect(formatSeason('fall', 1999)).toBe('Fall 1999')
  })

  test('title cases multi word seasons', () => {
    expect(formatSeason('spring', 2024)).toBe('Spring 2024')
  })

  test('handles a missing year', () => {
    expect(formatSeason('summer', null)).toBe('Summer')
  })

  test('handles a missing season', () => {
    expect(formatSeason(null, 2024)).toBe('2024')
    expect(formatSeason(null, null)).toBe('')
  })
})

describe('formatDay', () => {
  test('maps weekday indexes to Indonesian names', () => {
    expect(formatDay(0)).toBe('Senin')
    expect(formatDay(6)).toBe('Minggu')
  })

  test('returns an empty string when missing or out of range', () => {
    expect(formatDay(null)).toBe('')
    expect(formatDay(7)).toBe('')
  })
})
