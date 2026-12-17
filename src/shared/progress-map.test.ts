import { describe, expect, test } from 'vitest'
import { getProgressMapSnapshot, getProgressReadySnapshot, syncProgressMap } from '@/shared/progress-map'

const fallback = [
  { malId: 1, episodeNumber: 2, currentTime: 30, duration: 100, updatedAt: 1 },
  { malId: 7, episodeNumber: 1, currentTime: 5, duration: 200, updatedAt: 2, latestEpisode: 12 },
]

describe('syncProgressMap', () => {
  test('starts unready', () => {
    expect(getProgressReadySnapshot()).toBe(false)
  })

  test('fills the map from the fallback when storage is empty', async () => {
    await syncProgressMap(fallback)
    const snapshot = getProgressMapSnapshot()
    expect(snapshot.size).toBe(2)
    expect(snapshot.get(1)).toEqual(fallback[0])
    expect(snapshot.get(7)?.latestEpisode).toBe(12)
    expect(getProgressReadySnapshot()).toBe(true)
  })

  test('clears stale entries on the next sync', async () => {
    await syncProgressMap([fallback[0]])
    const snapshot = getProgressMapSnapshot()
    expect(snapshot.has(7)).toBe(false)
    expect(snapshot.size).toBe(1)
  })

  test('empties the map without fallback data', async () => {
    await syncProgressMap()
    expect(getProgressMapSnapshot().size).toBe(0)
  })
})
