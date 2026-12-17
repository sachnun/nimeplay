import { describe, expect, test } from 'vitest'
import { parseProgressItems, parseProgressRemovals } from '@/modules/progress/input'
import { PROGRESS_MAX_ITEMS, PROGRESS_MAX_REMOVALS } from '@/shared/progress'

const validItem = {
  malId: 21,
  episodeNumber: 3,
  currentTime: 120,
  duration: 1440,
  updatedAt: 1_700_000_000_123,
}

describe('parseProgressItems', () => {
  test('normalizes valid items and drops malformed entries', () => {
    expect(
      parseProgressItems([
        validItem,
        { ...validItem, malId: 0 },
        { ...validItem, malId: 5, updatedAt: 1_700_000_000_456.9, latestEpisode: '12' },
      ]),
    ).toEqual([
      { ...validItem, latestEpisode: null },
      {
        malId: 5,
        episodeNumber: 3,
        currentTime: 120,
        duration: 1440,
        updatedAt: 1_700_000_000_456,
        latestEpisode: 12,
      },
    ])
  })

  test('rejects malformed payloads and oversized batches', () => {
    expect(() => parseProgressItems(null)).toThrow('Invalid progress items')
    expect(() => parseProgressItems({ items: [validItem] })).toThrow('Invalid progress items')
    const tooMany = Array.from({ length: PROGRESS_MAX_ITEMS + 1 }, () => validItem)
    expect(() => parseProgressItems(tooMany)).toThrow('Too many progress items')
  })
})

describe('parseProgressRemovals', () => {
  test('deduplicates positive integer ids', () => {
    expect(parseProgressRemovals([7, 7, 3, 9])).toEqual([7, 3, 9])
  })

  test('rejects invalid, empty and oversized removals', () => {
    expect(() => parseProgressRemovals(null)).toThrow('Invalid progress ids')
    expect(() => parseProgressRemovals([])).toThrow('Missing progress ids')
    expect(() => parseProgressRemovals([1, '2'])).toThrow('Invalid progress id')
    expect(() => parseProgressRemovals([0])).toThrow('Invalid progress id')
    const tooMany = Array.from({ length: PROGRESS_MAX_REMOVALS + 1 }, (_, index) => index + 1)
    expect(() => parseProgressRemovals(tooMany)).toThrow('Too many progress ids')
  })
})
