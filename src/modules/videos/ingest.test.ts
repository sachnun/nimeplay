import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NetError } from '@/server/net/rate'
import type { VideoCandidate } from './candidates'
import type { VideoProbe } from './probe'

const state = vi.hoisted(() => ({
  downloadVideo: vi.fn(),
  ffprobeFile: vi.fn(),
  resolveVideoEpisodes: vi.fn(),
  collectVideoCandidates: vi.fn(),
  markVideoFailed: vi.fn(),
  markVideoProcessing: vi.fn(),
  markVideoReady: vi.fn(),
  uploadVideoFile: vi.fn(),
  log: vi.fn(),
  ok: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/server/runtime', async () => {
  const effect = await import('effect')
  return {
    runApp: (value: unknown) => effect.Effect.runPromise(value as never),
  }
})
vi.mock('@/server/logger', () => ({
  log: state.log,
  ok: state.ok,
  warn: state.warn,
  error: state.error,
}))
vi.mock('@/modules/media/prepare', async () => {
  const effect = await import('effect')
  return {
    resolveDirectSource: (dataContent: string) =>
      effect.Effect.succeed(
        dataContent === 'sokuja-source'
          ? { url: 'https://storages.sokuja.uk/episode.mp4', kind: 'file', ok: false }
          : { url: `https://cdn.example/${dataContent}`, kind: 'file', ok: true },
      ),
  }
})
vi.mock('./download', async importOriginal => {
  const actual = await importOriginal<typeof import('./download')>()
  return { ...actual, downloadVideo: state.downloadVideo }
})
vi.mock('./ffprobe', () => ({ ffprobeFile: state.ffprobeFile }))
vi.mock('./store', () => ({
  markVideoFailed: state.markVideoFailed,
  markVideoProcessing: state.markVideoProcessing,
  markVideoReady: state.markVideoReady,
}))
vi.mock('./candidates', () => ({
  collectVideoCandidates: state.collectVideoCandidates,
  resolveVideoEpisodes: state.resolveVideoEpisodes,
}))
vi.mock('@/modules/gphoto/upload', () => ({ uploadVideoFile: state.uploadVideoFile }))

const { pickBestCandidate, runVideoIngest } = await import('./ingest')
const { MissingVideoError, sanitizeErrorMessage } = await import('./errors')

function probe(height: number, durationMs = 1_200_000): VideoProbe {
  return {
    width: Math.round((height * 16) / 9),
    height,
    bitrateKbps: height * 4,
    durationMs,
    sizeBytes: 600_000_000,
    videoCodec: 'h264',
    audioCodec: 'aac',
    fps: 24,
    qualityLabel: `${height}p`,
  }
}

function candidate(index: number, quality: string): VideoCandidate {
  return {
    dataContent: `source-${index}`,
    quality,
    name: `MIRROR-${index}`,
    episodeId: 1,
    episodeSlug: 'anime:episode-1',
    source: 'animein',
  }
}

describe('pickBestCandidate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.downloadVideo.mockImplementation(async (_source, _dir, index: number) => ({
      path: `/tmp/candidate-${index}.mp4`,
      extension: 'mp4',
      kind: 'file',
    }))
  })

  test('stops after the first acceptable high-quality candidate', async () => {
    const probes = [probe(1080), probe(720), probe(480)]
    state.ffprobeFile.mockImplementation(async (path: string) => probes[Number(path.match(/(\d+)/)?.[1] ?? 0)])

    const result = await pickBestCandidate(
      [candidate(0, '1080p'), candidate(1, '720p'), candidate(2, '480p')],
      '/tmp',
    )

    expect(state.downloadVideo).toHaveBeenCalledTimes(1)
    expect(state.ffprobeFile).toHaveBeenCalledTimes(1)
    expect(result.best.candidate).toBe('MIRROR-0')
    expect(result.best.probe.height).toBe(1080)
    expect(result.attempts).toBe(1)
  })

  test('tries the next candidate when the first is below 720p', async () => {
    const probes = [probe(480), probe(720), probe(1080)]
    state.ffprobeFile.mockImplementation(async (path: string) => probes[Number(path.match(/(\d+)/)?.[1] ?? 0)])

    const result = await pickBestCandidate(
      [candidate(0, '480p'), candidate(1, '720p'), candidate(2, '1080p')],
      '/tmp',
    )

    expect(state.downloadVideo).toHaveBeenCalledTimes(2)
    expect(result.best.candidate).toBe('MIRROR-1')
    expect(result.best.probe.height).toBe(720)
    expect(result.attempts).toBe(2)
  })

  test('rejects too-short clips and falls back to another candidate', async () => {
    const probes = [probe(1080, 30_000), probe(1080)]
    state.ffprobeFile.mockImplementation(async (path: string) => probes[Number(path.match(/(\d+)/)?.[1] ?? 0)])

    const result = await pickBestCandidate([candidate(0, '1080p'), candidate(1, '1080p')], '/tmp')

    expect(state.downloadVideo).toHaveBeenCalledTimes(2)
    expect(result.best.candidate).toBe('MIRROR-1')
    expect(result.attempts).toBe(2)
  })

  test('skips failed downloads and keeps trying', async () => {
    state.downloadVideo
      .mockRejectedValueOnce(new Error('download failed'))
      .mockImplementation(async (_source, _dir, index: number) => ({
        path: `/tmp/candidate-${index}.mp4`,
        extension: 'mp4',
        kind: 'file',
      }))
    state.ffprobeFile.mockResolvedValue(probe(720))

    const result = await pickBestCandidate([candidate(0, '1080p'), candidate(1, '720p')], '/tmp')

    expect(state.downloadVideo).toHaveBeenCalledTimes(2)
    expect(result.best.candidate).toBe('MIRROR-1')
    expect(result.attempts).toBe(2)
  })

  test('keeps the best low-resolution candidate when none reaches 720p', async () => {
    const probes = [probe(360), probe(480), probe(360)]
    state.ffprobeFile.mockImplementation(async (path: string) => probes[Number(path.match(/(\d+)/)?.[1] ?? 0)])

    const result = await pickBestCandidate(
      [candidate(0, '480p'), candidate(1, '480p'), candidate(2, '360p')],
      '/tmp',
    )

    expect(state.downloadVideo).toHaveBeenCalledTimes(3)
    expect(result.best.candidate).toBe('MIRROR-1')
    expect(result.best.probe.height).toBe(480)
    expect(result.attempts).toBe(3)
  })

  test('tries sokuja candidates even when the probe fails', async () => {
    state.ffprobeFile.mockResolvedValue(probe(720))
    const source = { ...candidate(0, '720p'), dataContent: 'sokuja-source' }

    const result = await pickBestCandidate([source], '/tmp')

    expect(state.downloadVideo).toHaveBeenCalledTimes(1)
    expect(result.best.candidate).toBe('MIRROR-0')
    expect(result.best.probe.height).toBe(720)
  })
})

describe('runVideoIngest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.resolveVideoEpisodes.mockResolvedValue([{ id: 11, slug: 'animein:ep', source: 'animein' }])
    state.markVideoProcessing.mockResolvedValue(undefined)
    state.markVideoFailed.mockResolvedValue(undefined)
    state.markVideoReady.mockResolvedValue(undefined)
  })

  test('marks missing episodes with a permanent missing video error', async () => {
    state.collectVideoCandidates.mockResolvedValue({
      candidates: [],
      scrapeError: null,
      episodeCount: 1,
      scrapedCount: 0,
      mirrorCount: 0,
      sourceCount: 0,
    })

    await expect(runVideoIngest({ animeId: 7, episodeNumber: 1 })).rejects.toMatchObject({
      name: 'MissingVideoError',
      reason: 'episode_missing',
      message: 'episode not found at source',
    })
    expect(state.markVideoFailed).toHaveBeenCalledWith(7, 1, 11, 'episode not found at source')
  })

  test('marks scraped episodes without mirrors as missing video', async () => {
    state.collectVideoCandidates.mockResolvedValue({
      candidates: [],
      scrapeError: null,
      episodeCount: 1,
      scrapedCount: 1,
      mirrorCount: 0,
      sourceCount: 0,
    })

    await expect(runVideoIngest({ animeId: 7, episodeNumber: 1 })).rejects.toMatchObject({
      name: 'MissingVideoError',
      reason: 'mirrors_empty',
      message: 'source has no video mirrors',
    })
    expect(state.markVideoFailed).toHaveBeenCalledWith(7, 1, 11, 'source has no video mirrors')
  })

  test('rethrows scrape errors and records the sanitized message', async () => {
    const error = new NetError({
      host: 'xyz-api.animein.net',
      status: 403,
      message: 'HTTP 403 https://hidden.example/path?token=secret',
      retryAfterMs: 0,
    })
    state.collectVideoCandidates.mockResolvedValue({
      candidates: [],
      scrapeError: error,
      episodeCount: 1,
      scrapedCount: 0,
      mirrorCount: 0,
      sourceCount: 0,
    })

    await expect(runVideoIngest({ animeId: 7, episodeNumber: 1 })).rejects.toBe(error)
    expect(state.markVideoFailed).toHaveBeenCalledWith(7, 1, 11, 'HTTP 403 [url]')
  })

  test('logs safe candidate metadata after selection', async () => {
    const previousAuth = process.env.GPHOTO_AUTH_DATA
    process.env.GPHOTO_AUTH_DATA = 'test-auth'
    state.collectVideoCandidates.mockResolvedValue({
      candidates: [candidate(0, '720p')],
      scrapeError: null,
      episodeCount: 1,
      scrapedCount: 1,
      mirrorCount: 1,
      sourceCount: 1,
    })
    state.downloadVideo.mockImplementation(async (_source, _dir, index: number) => ({
      path: `/tmp/candidate-${index}.mp4`,
      extension: 'mp4',
      kind: 'file',
    }))
    state.ffprobeFile.mockResolvedValue(probe(720))
    state.uploadVideoFile.mockResolvedValue({ mediaKey: 'media-key', size: 600_000_000, skipped: false })

    await runVideoIngest({ animeId: 7, episodeNumber: 1 })

    const selectedLog = state.ok.mock.calls.find(([message]) => message === '[video] selected')
    expect(selectedLog?.[1]).toMatchObject({
      candidate: 'MIRROR-0',
      quality: '720p',
      attempts: 1,
    })
    expect(state.markVideoReady).toHaveBeenCalled()
    if (previousAuth === undefined) delete process.env.GPHOTO_AUTH_DATA
    else process.env.GPHOTO_AUTH_DATA = previousAuth
  })
})
