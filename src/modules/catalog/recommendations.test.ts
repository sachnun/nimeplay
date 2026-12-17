import { describe, expect, test } from 'vitest'
import { historyWeight, normalizeHistory } from '@/modules/catalog/recommendations'
import type { RecommendationHistoryItem } from '@/shared/recommendations'

const NOW = Date.UTC(2026, 0, 1)
const DAY = 86_400_000

function entry(overrides: Partial<RecommendationHistoryItem> = {}): RecommendationHistoryItem {
  return {
    malId: 1,
    episodeNumber: 12,
    currentTime: 1200,
    duration: 1440,
    updatedAt: NOW - 2 * DAY,
    ...overrides,
  }
}

describe('historyWeight', () => {
  test('favors recent watches over old ones', () => {
    const recent = entry({ malId: 1, updatedAt: NOW - 2 * DAY })
    const old = entry({ malId: 2, updatedAt: NOW - 180 * DAY })
    expect(historyWeight(recent, NOW)).toBeGreaterThan(historyWeight(old, NOW))
  })

  test('favors completed episodes over partial ones', () => {
    const completed = entry({ malId: 1, currentTime: 1440 })
    const partial = entry({ malId: 2, currentTime: 60 })
    expect(historyWeight(completed, NOW)).toBeGreaterThan(historyWeight(partial, NOW))
  })

  test('favors deeper episode progress', () => {
    const deep = entry({ malId: 1, episodeNumber: 24 })
    const early = entry({ malId: 2, episodeNumber: 1 })
    expect(historyWeight(deep, NOW)).toBeGreaterThan(historyWeight(early, NOW))
  })

  test('keeps weights finite for invalid timestamps', () => {
    const weight = historyWeight(entry({ updatedAt: Number.NaN }), NOW)
    expect(Number.isFinite(weight)).toBe(true)
    expect(weight).toBeGreaterThan(0)
  })
})

describe('normalizeHistory', () => {
  test('keeps the most recent entry per anime', () => {
    const older = entry({ malId: 1, updatedAt: NOW - 10 * DAY })
    const newer = entry({ malId: 1, updatedAt: NOW - DAY })
    const other = entry({ malId: 2 })
    const result = normalizeHistory([older, other, newer])
    expect(result).toHaveLength(2)
    expect(result.find(item => item.malId === 1)?.updatedAt).toBe(newer.updatedAt)
  })
})
