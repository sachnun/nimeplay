import { beforeEach, describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  resolveEpisode: vi.fn(),
  getPlayableEpisodeNumbers: vi.fn(),
  findReadyVideo: vi.fn(),
  gphotoPlayPath: vi.fn(),
}))

vi.mock('@/modules/episodes/queries', () => ({
  resolveEpisode: state.resolveEpisode,
  getPlayableEpisodeNumbers: state.getPlayableEpisodeNumbers,
}))
vi.mock('@/modules/gphoto/playback', () => ({ gphotoPlayPath: state.gphotoPlayPath }))
vi.mock('@/modules/videos/store', () => ({ findReadyVideo: state.findReadyVideo }))
vi.mock('@/server/runtime', async () => {
  const effect = await import('effect')
  return {
    runApp: (value: unknown) => effect.Effect.runPromise(value as never),
  }
})

const { getEpisodeInfo, getEpisodeStream, gphotoStreamForVideo } = await import('./player')

const resolved = {
  animeId: 7,
  anime: { title: 'Anime', thumbnail: 'thumb' },
  candidates: [{ episodeSlug: 'otakudesu:ep-1', source: 'otakudesu' }],
}

const readyVideo = {
  gphotoMediaKey: 'key-123',
  gphotoContentVersion: 3,
  qualityLabel: '1080p',
  height: 1080,
}

describe('player episode resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.resolveEpisode.mockResolvedValue(resolved)
    state.getPlayableEpisodeNumbers.mockResolvedValue([1, 2])
    state.findReadyVideo.mockResolvedValue(readyVideo)
    state.gphotoPlayPath.mockResolvedValue('/media/stream/gphoto.mp4')
  })

  test('serves a ready gphoto video', async () => {
    await expect(getEpisodeInfo(1, 1)).resolves.toMatchObject({
      anime: { malId: 1, title: 'Anime' },
      episode: { qualities: ['1080p'] },
    })
    await expect(getEpisodeStream(1, 1, '1080p')).resolves.toEqual({
      playUrl: '/media/stream/gphoto.mp4',
      kind: 'file',
      quality: '1080p',
    })
    expect(state.gphotoPlayPath).toHaveBeenCalledWith('key-123', 3, 1080)
  })

  test('returns no stream or info when no gphoto video is ready', async () => {
    state.findReadyVideo.mockResolvedValue(null)
    await expect(getEpisodeInfo(1, 1)).resolves.toBeNull()
    await expect(getEpisodeStream(1, 1, '720p')).resolves.toBeNull()
    expect(state.gphotoPlayPath).not.toHaveBeenCalled()
  })

  test('returns no stream when the ready video has no gphoto media key', async () => {
    state.findReadyVideo.mockResolvedValue({ ...readyVideo, gphotoMediaKey: null })
    await expect(getEpisodeInfo(1, 1)).resolves.toBeNull()
    await expect(getEpisodeStream(1, 1, '1080p')).resolves.toBeNull()
  })

  test('builds a gphoto stream with a fallback quality label', async () => {
    await expect(gphotoStreamForVideo({ ...readyVideo, qualityLabel: null, height: 720 } as never)).resolves.toEqual({
      playUrl: '/media/stream/gphoto.mp4',
      kind: 'file',
      quality: '720p',
    })
    await expect(gphotoStreamForVideo({ ...readyVideo, gphotoMediaKey: null } as never)).resolves.toBeNull()
    expect(state.gphotoPlayPath).toHaveBeenCalledWith('key-123', 3, 720)
    expect(state.gphotoPlayPath).toHaveBeenCalledTimes(1)
  })
})
