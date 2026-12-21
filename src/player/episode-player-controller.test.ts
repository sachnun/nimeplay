import { describe, expect, test, vi } from 'vitest'

vi.mock('@/actions/player', () => ({
  fetchEpisodeInfo: vi.fn(),
  fetchEpisodeStream: vi.fn(),
  fetchSkipTimes: vi.fn(async () => []),
}))
vi.mock('@/shared/progress-sync', () => ({ pullAnimeProgress: vi.fn(async () => {}) }))
vi.mock('@/shared/progress-storage', () => ({
  getAutoSkip: vi.fn(async () => false),
  getEpisodeStatus: vi.fn(async () => null),
  getProgress: vi.fn(async () => null),
  markWatched: vi.fn(async () => {}),
  progressKey: (malId: number, episodeNumber: number) => `${malId}:${episodeNumber}`,
  saveProgress: vi.fn(async () => {}),
  setAutoSkip: vi.fn(async () => {}),
}))

import { EpisodePlayerController } from '@/player/episode-player-controller'

function createPlayer() {
  return new EpisodePlayerController(
    {
      malId: 1,
      episodeNumber: 2,
      episode: { title: 'Episode 2', qualities: ['720p'] },
      episodes: [1, 2],
      animeTitle: 'Anime',
      animeThumbnail: '',
    },
    () => {},
    () => {},
  )
}

describe('EpisodePlayer progress store', () => {
  test('time updates notify only progress listeners', () => {
    vi.stubGlobal('document', { visibilityState: 'visible' })
    const player = createPlayer()
    const onState = vi.fn()
    const onProgress = vi.fn()
    player.subscribe(onState)
    player.subscribeProgress(onProgress)

    const video = { currentTime: 12, buffered: { length: 0 } } as unknown as HTMLVideoElement
    ;(player as unknown as { onTimeUpdate(video: HTMLVideoElement): void }).onTimeUpdate(video)

    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onState).not.toHaveBeenCalled()
    expect(player.getProgressSnapshot().currentTime).toBe(12)
  })
})
