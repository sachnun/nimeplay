import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const remote = vi.hoisted(() => ({
  store: {
    clearProgress: vi.fn(),
    removeEpisodeProgress: vi.fn(),
    removeProgress: vi.fn(),
    saveProgress: vi.fn(),
  },
}))

import {
  applyRemoteAnimeProgress,
  applyRemoteLatestProgress,
  clearAllProgress,
  episodeOpacity,
  getAutoSkip,
  getContinueWatching,
  getEpisodeProgressMap,
  getEpisodeStatus,
  getProgress,
  markWatched,
  progressKey,
  removeAnimeProgress,
  removeEpisodeProgress,
  saveProgress,
  selectLatestEpisodeProgress,
  setAutoSkip,
  setProgressMode,
  statusFromRatio,
} from '@/shared/progress-storage'

describe('progressKey', () => {
  test('joins the anime and episode numbers', () => {
    expect(progressKey(21, 3)).toBe('21:3')
  })
})

describe('statusFromRatio', () => {
  test('marks a completed episode at the threshold', () => {
    expect(statusFromRatio(0.85)).toBe('completed')
    expect(statusFromRatio(1)).toBe('completed')
  })

  test('marks partial progress as in progress', () => {
    expect(statusFromRatio(0.84)).toBe('in_progress')
    expect(statusFromRatio(0.01)).toBe('in_progress')
  })

  test('marks a zero ratio as unstarted', () => {
    expect(statusFromRatio(0)).toBe('unstarted')
  })
})

describe('episodeOpacity', () => {
  test('leaves unwatched episodes fully opaque', () => {
    expect(episodeOpacity(0)).toBe(1)
    expect(episodeOpacity(-1)).toBe(1)
  })

  test('fades episodes as progress grows', () => {
    expect(episodeOpacity(0.5)).toBe(0.75)
    expect(episodeOpacity(1)).toBe(0.5)
  })

  test('never fades below half opacity', () => {
    expect(episodeOpacity(2)).toBe(0.5)
  })
})

describe('selectLatestEpisodeProgress', () => {
  test('keeps the furthest episode per anime even when an earlier episode was rewatched later', () => {
    const result = selectLatestEpisodeProgress([
      {
        malId: 21,
        episodeNumber: 4,
        currentTime: 80,
        duration: 100,
        updatedAt: 300,
        latestEpisode: 12,
      },
      {
        malId: 21,
        episodeNumber: 7,
        currentTime: 100,
        duration: 100,
        updatedAt: 200,
        latestEpisode: 12,
      },
      {
        malId: 9,
        episodeNumber: 2,
        currentTime: 10,
        duration: 100,
        updatedAt: 100,
      },
    ])

    expect(result.map(item => [item.malId, item.episodeNumber])).toEqual([
      [21, 7],
      [9, 2],
    ])
  })
})

describe('logged in progress', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setProgressMode(remote.store)
    remote.store.saveProgress.mockResolvedValue(undefined)
    remote.store.removeProgress.mockResolvedValue(undefined)
    remote.store.removeEpisodeProgress.mockResolvedValue(undefined)
    remote.store.clearProgress.mockResolvedValue(undefined)
  })

  afterEach(() => setProgressMode(null))

  test('writes progress straight to the database and mirrors it in memory', async () => {
    await saveProgress('21:3', {
      malId: 21,
      episodeNumber: 3,
      currentTime: 10,
      duration: 100,
      latestEpisode: 12,
    })

    expect(remote.store.saveProgress).toHaveBeenCalledTimes(1)
    const [items] = remote.store.saveProgress.mock.calls[0] as { malId: number; updatedAt: number }[][]
    expect(items[0]).toMatchObject({
      malId: 21,
      episodeNumber: 3,
      currentTime: 10,
      duration: 100,
      latestEpisode: 12,
    })
    expect(typeof items[0]?.updatedAt).toBe('number')
    expect(await getProgress('21:3')).toMatchObject({ currentTime: 10, duration: 100 })
    expect((await getContinueWatching()).map(item => item.malId)).toEqual([21])
  })

  test('marks watched episodes as completed in the database', async () => {
    await markWatched('21:3', {
      malId: 21,
      episodeNumber: 3,
      currentTime: 1,
      duration: 1,
      latestEpisode: 12,
    })

    const [items] = remote.store.saveProgress.mock.calls[0] as { currentTime: number; duration: number }[][]
    expect(items[0]).toMatchObject({ currentTime: 1, duration: 1 })
    expect(await getEpisodeStatus('21:3')).toBe('completed')
  })

  test('removes single episodes, anime rows, and all progress in the database', async () => {
    await saveProgress('21:3', { malId: 21, episodeNumber: 3, currentTime: 10, duration: 100 })
    await saveProgress('21:4', { malId: 21, episodeNumber: 4, currentTime: 10, duration: 100 })
    await saveProgress('7:1', { malId: 7, episodeNumber: 1, currentTime: 10, duration: 100 })

    await removeEpisodeProgress(21, 4)
    expect(remote.store.removeEpisodeProgress).toHaveBeenCalledWith([{ malId: 21, episodeNumber: 4 }])
    expect(await getProgress('21:4')).toBeNull()

    await removeAnimeProgress(21)
    expect(remote.store.removeProgress).toHaveBeenCalledWith([21])
    expect(await getEpisodeProgressMap(21)).toEqual({})
    expect(await getProgress('7:1')).not.toBeNull()

    await clearAllProgress()
    expect(remote.store.clearProgress).toHaveBeenCalledTimes(1)
    expect(await getContinueWatching()).toEqual([])
  })

  test('applies remote latest progress without dropping older episode rows', async () => {
    setProgressMode(remote.store)
    applyRemoteAnimeProgress(21, [
      { malId: 21, episodeNumber: 2, currentTime: 10, duration: 100, updatedAt: 1 },
      { malId: 21, episodeNumber: 3, currentTime: 10, duration: 100, updatedAt: 2 },
    ])
    applyRemoteAnimeProgress(7, [
      { malId: 7, episodeNumber: 1, currentTime: 20, duration: 100, updatedAt: 2 },
    ])

    applyRemoteLatestProgress(
      [
        { malId: 21, episodeNumber: 4, currentTime: 10, duration: 100, updatedAt: 3 },
        { malId: 7, episodeNumber: 1, currentTime: 20, duration: 100, updatedAt: 4 },
      ],
    )

    expect(await getEpisodeProgressMap(21)).toEqual({ '21:2': 0.1, '21:3': 0.1, '21:4': 0.1 })
    expect(await getProgress('7:1')).toMatchObject({ currentTime: 20, updatedAt: 4 })

    applyRemoteLatestProgress([{ malId: 7, episodeNumber: 1, currentTime: 20, duration: 100, updatedAt: 4 }])
    expect(await getEpisodeProgressMap(21)).toEqual({})
  })
})

describe('outside the browser', () => {
  test('reads empty progress and prefs', async () => {
    expect(await getProgress('21:3')).toBeNull()
    expect(await getEpisodeStatus('21:3')).toBe('unstarted')
    expect(await getEpisodeProgressMap(21)).toEqual({})
    expect(await getContinueWatching()).toEqual([])
    expect(await getAutoSkip()).toBe(false)
  })

  test('accepts writes without touching storage', async () => {
    await expect(
      saveProgress('21:3', { malId: 21, episodeNumber: 3, currentTime: 10, duration: 100 }),
    ).resolves.toBeUndefined()
    await expect(
      markWatched('21:3', { malId: 21, episodeNumber: 3, currentTime: 10, duration: 100 }),
    ).resolves.toBeUndefined()
    await expect(setAutoSkip(true)).resolves.toBeUndefined()
    await expect(removeEpisodeProgress(21, 3)).resolves.toBeUndefined()
    await expect(removeAnimeProgress(21)).resolves.toBeUndefined()
    await expect(clearAllProgress()).resolves.toBeUndefined()
  })
})
