import { Effect } from 'effect'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NetError } from '@/server/net/rate'

const state = vi.hoisted(() => ({
  resolveEpisode: vi.fn(),
  getPlayableEpisodeNumbers: vi.fn(),
  loadScrapedEpisode: vi.fn(),
  resolveStreamFromMirrors: vi.fn(),
  findReadyVideo: vi.fn(),
  gphotoPlayPath: vi.fn(),
}))

vi.mock('@/modules/episodes/queries', () => ({
  resolveEpisode: state.resolveEpisode,
  getPlayableEpisodeNumbers: state.getPlayableEpisodeNumbers,
}))
vi.mock('@/modules/episodes/scraped', () => ({ loadScrapedEpisode: state.loadScrapedEpisode }))
vi.mock('@/modules/media/stream-resolve', () => ({ resolveStreamFromMirrors: state.resolveStreamFromMirrors }))
vi.mock('@/modules/gphoto/playback', () => ({ gphotoPlayPath: state.gphotoPlayPath }))
vi.mock('@/modules/videos/store', () => ({ findReadyVideo: state.findReadyVideo }))
vi.mock('@/server/runtime', async () => {
  const effect = await import('effect')
  return {
    runApp: (value: unknown) => effect.Effect.runPromise(value as never),
  }
})

const { getEpisodeInfo, getEpisodeStream } = await import('./player')

const resolved = {
  animeId: 7,
  anime: { title: 'Anime', thumbnail: 'thumb' },
  candidates: [{ episodeSlug: 'otakudesu:ep-1', source: 'otakudesu' }],
}

const scraped = {
  title: 'Episode 1',
  animeSlug: 'anime',
  animeTitle: 'Anime',
  mirrors: [{ quality: '720p', sources: [{ name: 'mega', dataContent: 'ref' }] }],
  episodeNav: [],
  thumbnail: '',
}

const mirrorStream = { playUrl: '/media/stream/mirror.m3u8', kind: 'hls' as const, quality: '720p' }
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
    state.loadScrapedEpisode.mockReturnValue(Effect.succeed(scraped))
    state.resolveStreamFromMirrors.mockReturnValue(Effect.succeed(mirrorStream))
    state.findReadyVideo.mockResolvedValue(readyVideo)
    state.gphotoPlayPath.mockResolvedValue('/media/stream/gphoto.mp4')
  })

  test('prefers a ready gphoto video over live mirrors', async () => {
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
    expect(state.loadScrapedEpisode).not.toHaveBeenCalled()
  })

  test('scrapes mirrors live when forceMirror is requested for a ready episode', async () => {
    await expect(getEpisodeStream(1, 1, '1080p', { forceMirror: true })).resolves.toEqual(mirrorStream)
    expect(state.findReadyVideo).toHaveBeenCalledWith(7, 1)
    expect(state.gphotoPlayPath).not.toHaveBeenCalled()
    expect(state.loadScrapedEpisode).toHaveBeenCalledWith('otakudesu:ep-1')
  })

  test('returns no stream or info when no gphoto video is ready', async () => {
    state.findReadyVideo.mockResolvedValue(null)
    await expect(getEpisodeInfo(1, 1)).resolves.toBeNull()
    await expect(getEpisodeStream(1, 1, '720p')).resolves.toBeNull()
    await expect(getEpisodeStream(1, 1, '720p', { forceMirror: true })).resolves.toBeNull()
    expect(state.loadScrapedEpisode).not.toHaveBeenCalled()
    expect(state.resolveStreamFromMirrors).not.toHaveBeenCalled()
  })

  test('returns no stream when the ready video has no gphoto media key', async () => {
    state.findReadyVideo.mockResolvedValue({ ...readyVideo, gphotoMediaKey: null })
    await expect(getEpisodeInfo(1, 1)).resolves.toBeNull()
    await expect(getEpisodeStream(1, 1, '1080p')).resolves.toBeNull()
  })

  test('continues when a live scrape fails', async () => {
    state.resolveEpisode.mockResolvedValue({
      ...resolved,
      candidates: [
        { episodeSlug: 'otakudesu:ep-1', source: 'otakudesu' },
        { episodeSlug: 'otakudesu:ep-2', source: 'otakudesu' },
      ],
    })
    state.loadScrapedEpisode
      .mockReturnValueOnce(
        Effect.fail(
          new NetError({ host: 'otakudesu.blog', status: 403, message: 'HTTP 403', retryAfterMs: 0 }),
        ),
      )
      .mockReturnValueOnce(Effect.succeed(scraped))

    await expect(getEpisodeStream(1, 1, '720p', { forceMirror: true })).resolves.toEqual(mirrorStream)
    expect(state.resolveStreamFromMirrors).toHaveBeenCalledWith(scraped.mirrors, '720p')
  })

  test('returns no stream when all live scrapes fail', async () => {
    state.loadScrapedEpisode.mockReturnValue(
      Effect.fail(
        new NetError({ host: 'otakudesu.blog', status: 403, message: 'HTTP 403', retryAfterMs: 0 }),
      ),
    )

    await expect(getEpisodeStream(1, 1, '720p', { forceMirror: true })).resolves.toBeNull()
  })
})
