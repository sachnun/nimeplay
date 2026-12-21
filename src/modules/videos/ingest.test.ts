import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { VideoCandidate } from './candidates'
import type { VideoProbe } from './probe'

const state = vi.hoisted(() => ({
  downloadVideo: vi.fn(),
  ffprobeFile: vi.fn(),
}))

vi.mock('@/server/runtime', async () => {
  const effect = await import('effect')
  return {
    runApp: (value: unknown) => effect.Effect.runPromise(value as never),
  }
})
vi.mock('@/modules/media/prepare', async () => {
  const effect = await import('effect')
  return {
    resolveDirectSource: (dataContent: string) =>
      effect.Effect.succeed({ url: `https://cdn.example/${dataContent}`, kind: 'file', ok: true }),
  }
})
vi.mock('./download', () => ({ downloadVideo: state.downloadVideo }))
vi.mock('./ffprobe', () => ({ ffprobeFile: state.ffprobeFile }))
vi.mock('./store', () => ({
  markVideoFailed: vi.fn(),
  markVideoProcessing: vi.fn(),
  markVideoReady: vi.fn(),
}))
vi.mock('./candidates', () => ({ collectVideoCandidates: vi.fn(), resolveVideoEpisodes: vi.fn() }))
vi.mock('@/modules/gphoto/upload', () => ({ uploadVideoFile: vi.fn() }))

const { pickBestCandidate } = await import('./ingest')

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
})
