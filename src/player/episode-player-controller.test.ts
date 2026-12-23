import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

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

import { fetchEpisodeStream } from '@/actions/player'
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

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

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

describe('EpisodePlayer initial stream', () => {
  test('uses the server-provided stream without another server action', async () => {
    vi.stubGlobal('window', {})
    const player = new EpisodePlayerController(
      {
        malId: 1,
        episodeNumber: 2,
        episode: { title: 'Episode 2', qualities: ['720p'] },
        episodes: [1, 2],
        animeTitle: 'Anime',
        animeThumbnail: '',
        initialStream: { playUrl: '/media/stream/ssr.mp4', kind: 'file', quality: '720p' },
      },
      () => {},
      () => {},
    )
    const internals = player as unknown as { loadEpisodeSource(): void }
    internals.loadEpisodeSource()
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(player.directUrl).toBe('/media/stream/ssr.mp4')
    expect(player.directKind).toBe('file')
    expect(fetchEpisodeStream).not.toHaveBeenCalled()
  })

  test('waits for progress loading before resuming and autoplaying', async () => {
    const player = createPlayer()
    let resolveGate: (() => void) | undefined
    const gate = new Promise<void>(resolve => {
      resolveGate = resolve
    })
    const internals = player as unknown as {
      resetSettled: Promise<void> | null
      resetEpoch: number
      mounted: boolean
      autoPlayOnLoad: boolean
      progressTracker: { resumeTime: number }
      resumeAndAutoplay(video: HTMLVideoElement): Promise<void>
    }
    internals.resetSettled = gate
    internals.resetEpoch = 0
    internals.mounted = true
    internals.autoPlayOnLoad = true
    internals.progressTracker.resumeTime = 42
    const play = vi.fn(async () => {})
    const video = { currentTime: 0, paused: true, play } as unknown as HTMLVideoElement

    const pending = internals.resumeAndAutoplay(video)
    await Promise.resolve()
    expect(video.currentTime).toBe(0)
    expect(play).not.toHaveBeenCalled()

    resolveGate?.()
    await pending
    expect(video.currentTime).toBe(42)
    expect(play).toHaveBeenCalledTimes(1)
  })
})
