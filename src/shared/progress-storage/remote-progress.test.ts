import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  applyRemoteAnimeProgress,
  applyRemoteLatestProgress,
  clearRemoteProgress,
  deleteRemoteProgressAnime,
  deleteRemoteProgressItem,
  getRemoteProgressItem,
  isRemote,
  listRemoteProgress,
  setProgressMode,
  setRemoteProgressItem,
  type ProgressRemoteStore,
} from '@/shared/progress-storage/remote-progress'
import { subscribeRemoteProgress } from '@/shared/progress-storage/events'
import type { WatchProgress } from '@/shared/types/player'

function item(malId: number, episodeNumber: number, updatedAt = 1): WatchProgress {
  return { malId, episodeNumber, currentTime: 10, duration: 100, updatedAt }
}

const store: ProgressRemoteStore = {
  saveProgress: async () => {},
  removeProgress: async () => {},
  removeEpisodeProgress: async () => {},
  clearProgress: async () => {},
}

afterEach(() => {
  setProgressMode(null)
})

describe('remote progress state', () => {
  test('stays inactive until a remote store is set', () => {
    expect(isRemote()).toBe(false)
    applyRemoteLatestProgress([item(1, 1)])
    expect(listRemoteProgress()).toEqual([])

    setProgressMode(store)
    expect(isRemote()).toBe(true)
    setProgressMode(null)
    expect(isRemote()).toBe(false)
  })

  test('stores, lists and removes individual items and anime groups', () => {
    setProgressMode(store)
    setRemoteProgressItem('1:1', item(1, 1))
    setRemoteProgressItem('1:2', item(1, 2))
    setRemoteProgressItem('2:1', item(2, 1))

    expect(getRemoteProgressItem('1:1')).toEqual(item(1, 1))
    expect(listRemoteProgress()).toHaveLength(3)

    deleteRemoteProgressItem('1:1')
    expect(getRemoteProgressItem('1:1')).toBeNull()

    deleteRemoteProgressAnime(1)
    expect(listRemoteProgress().map(entry => entry.malId)).toEqual([2])

    clearRemoteProgress()
    expect(listRemoteProgress()).toEqual([])
  })

  test('applies the latest snapshot, keeping the furthest episode per anime, and notifies listeners', () => {
    setProgressMode(store)
    const listener = vi.fn()
    const unsubscribe = subscribeRemoteProgress(listener)

    applyRemoteLatestProgress([item(1, 1), item(1, 3, 2), item(2, 1)])
    expect(listRemoteProgress().map(entry => [entry.malId, entry.episodeNumber])).toEqual([
      [1, 3],
      [2, 1],
    ])
    expect(listener).toHaveBeenCalledTimes(1)

    applyRemoteLatestProgress([item(1, 2)])
    expect(listRemoteProgress().map(entry => [entry.malId, entry.episodeNumber])).toEqual([[1, 2]])

    unsubscribe()
    applyRemoteLatestProgress([item(2, 2)])
    expect(listener).toHaveBeenCalledTimes(2)
  })

  test('replaces one anime without touching others and resets when the store changes', () => {
    setProgressMode(store)
    const listener = vi.fn()
    subscribeRemoteProgress(listener)

    applyRemoteAnimeProgress(1, [item(1, 1), item(1, 2)])
    applyRemoteAnimeProgress(2, [item(2, 1)])
    expect(listRemoteProgress()).toHaveLength(3)

    applyRemoteAnimeProgress(1, [item(1, 4)])
    expect(listRemoteProgress().map(entry => [entry.malId, entry.episodeNumber])).toEqual([
      [2, 1],
      [1, 4],
    ])
    expect(listener).toHaveBeenCalledTimes(3)

    setProgressMode(store)
    expect(listRemoteProgress()).toEqual([])
  })
})
