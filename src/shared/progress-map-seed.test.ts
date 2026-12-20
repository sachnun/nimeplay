import { describe, expect, test, vi } from 'vitest'

vi.mock('@/actions/progress', () => ({
  clearProgress: vi.fn(async () => {}),
  readProgress: vi.fn(async () => ({ status: 'unchanged', etag: '' })),
  readAnimeProgress: vi.fn(async () => ({ status: 'unchanged', etag: '' })),
  removeProgress: vi.fn(async () => {}),
  removeEpisodeProgress: vi.fn(async () => {}),
  saveProgress: vi.fn(async () => {}),
}))

import {
  getProgressMapSnapshot,
  getProgressReadySnapshot,
  latestProgressMap,
  seedProgressMap,
} from '@/shared/progress-map'

const seeded = [
  { malId: 1, episodeNumber: 2, currentTime: 30, duration: 100, updatedAt: 1 },
  { malId: 7, episodeNumber: 1, currentTime: 5, duration: 200, updatedAt: 2, latestEpisode: 12 },
]

describe('seedProgressMap', () => {
  test('fills the map once from server data', () => {
    expect(getProgressReadySnapshot()).toBe(false)

    expect(seedProgressMap(seeded)).toBe(true)

    const snapshot = getProgressMapSnapshot()
    expect(snapshot.size).toBe(2)
    expect(snapshot.get(1)).toEqual(seeded[0])
    expect(snapshot.get(7)?.latestEpisode).toBe(12)
    expect(getProgressReadySnapshot()).toBe(true)

    expect(seedProgressMap([{ malId: 3, episodeNumber: 1, currentTime: 1, duration: 2, updatedAt: 3 }])).toBe(false)

    expect(getProgressMapSnapshot().has(3)).toBe(false)
    expect(getProgressMapSnapshot().size).toBe(2)
  })
})

describe('latestProgressMap', () => {
  test('keeps one entry per anime', () => {
    const map = latestProgressMap([
      { malId: 1, episodeNumber: 1, currentTime: 1, duration: 10, updatedAt: 1 },
      { malId: 2, episodeNumber: 1, currentTime: 3, duration: 10, updatedAt: 3 },
      { malId: 1, episodeNumber: 2, currentTime: 2, duration: 10, updatedAt: 2 },
    ])

    expect(map.size).toBe(2)
    expect(map.get(1)?.episodeNumber).toBe(2)
  })
})
