import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveDirectSource, type DirectSource } from '@/modules/media/prepare'
import { runApp } from '@/server/runtime'
import { collectVideoCandidates, resolveVideoEpisodes, type VideoCandidate } from './candidates'
import { downloadVideo, needsCurlFallback, type DownloadedVideo } from './download'
import { ffprobeFile } from './ffprobe'
import { compareProbes, type VideoProbe } from './probe'
import { markVideoFailed, markVideoProcessing, markVideoReady } from './store'
import { uploadVideoFile } from '@/modules/gphoto/upload'
import { log, ok } from '@/server/logger'
import { MissingVideoError, sanitizeErrorMessage } from './errors'

export interface VideoIngestInput {
  animeId: number
  episodeNumber: number
  episodeId?: number | null
}

export interface VideoIngestResult {
  mediaKey: string
  probe: VideoProbe
  skipped: boolean
  attempts: number
}

interface ProbedCandidate {
  file: DownloadedVideo
  probe: VideoProbe
  candidate: string
}

function errorMessage(error: unknown): string {
  return sanitizeErrorMessage(error)
}

function uploadAuthData(): string {
  const value = process.env.GPHOTO_AUTH_DATA ?? ''
  if (!value.trim()) throw new Error('GPHOTO_AUTH_DATA is not set')
  return value
}

async function resolveSource(dataContent: string): Promise<DirectSource | null> {
  try {
    const source = await runApp(resolveDirectSource(dataContent))
    if (!source.url || !source.kind) return null
    if (!source.ok && !needsCurlFallback(source.url)) return null
    return source
  } catch {
    return null
  }
}

const ACCEPTABLE_MIN_HEIGHT = 720
const ACCEPTABLE_MIN_DURATION_MS = 60_000

function isAcceptableProbe(probe: VideoProbe): boolean {
  return probe.height >= ACCEPTABLE_MIN_HEIGHT && probe.durationMs >= ACCEPTABLE_MIN_DURATION_MS
}

export async function pickBestCandidate(
  candidates: VideoCandidate[],
  dir: string,
): Promise<{ best: ProbedCandidate; attempts: number }> {
  let best: ProbedCandidate | null = null
  let attempts = 0
  let lastError = 'no playable video candidate'
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index]
    if (!candidate) continue
    const source = await resolveSource(candidate.dataContent)
    if (!source) continue
    let file: DownloadedVideo | null = null
    try {
      attempts += 1
      file = await downloadVideo(source, dir, index)
      const probe = await ffprobeFile(file.path)
      if (!best || compareProbes(probe, best.probe) > 0) {
        if (best) await rm(best.file.path, { force: true }).catch(() => {})
        best = { file, probe, candidate: candidate.name }
      } else {
        await rm(file.path, { force: true }).catch(() => {})
      }
      if (isAcceptableProbe(probe)) break
    } catch (error) {
      lastError = errorMessage(error)
      if (file) await rm(file.path, { force: true }).catch(() => {})
    }
  }
  if (!best) throw new Error(lastError)
  return { best, attempts }
}

export async function runVideoIngest(input: VideoIngestInput): Promise<VideoIngestResult> {
  const episodes = await resolveVideoEpisodes(input.animeId, input.episodeNumber)
  const episodeId = episodes[0]?.id ?? input.episodeId ?? null
  await markVideoProcessing(input.animeId, input.episodeNumber, episodeId)
  log('[video] start', {
    animeId: input.animeId,
    episodeNumber: input.episodeNumber,
    episodes: episodes.length,
    sources: episodes.map(episode => episode.source),
  })

  const dir = await mkdtemp(join(tmpdir(), 'nimeplay-video-'))
  try {
    const collected = await collectVideoCandidates(episodes)
    const { candidates, scrapeError } = collected
    log('[video] scraped', {
      animeId: input.animeId,
      episodeNumber: input.episodeNumber,
      episodes: collected.episodeCount,
      scraped: collected.scrapedCount,
      mirrors: collected.mirrorCount,
      sources: collected.sourceCount,
      candidates: candidates.length,
      scrapeError: scrapeError ? sanitizeErrorMessage(scrapeError) : null,
    })
    if (candidates.length === 0) {
      if (scrapeError) throw scrapeError
      if (collected.scrapedCount === 0) {
        throw new MissingVideoError('episode_missing', 'episode not found at source')
      }
      throw new MissingVideoError('mirrors_empty', 'source has no video mirrors')
    }
    const pickStartedAt = Date.now()
    const { best, attempts } = await pickBestCandidate(candidates, dir)
    ok('[video] selected', {
      animeId: input.animeId,
      episodeNumber: input.episodeNumber,
      candidate: best.candidate,
      quality: best.probe.qualityLabel,
      width: best.probe.width,
      height: best.probe.height,
      bitrateKbps: best.probe.bitrateKbps,
      durationMs: best.probe.durationMs,
      sizeBytes: best.probe.sizeBytes,
      fps: best.probe.fps,
      attempts,
      ms: Date.now() - pickStartedAt,
    })
    const authData = uploadAuthData()
    const fileName = `anime-${input.animeId}-ep-${input.episodeNumber}.${best.file.extension}`
    const uploadStartedAt = Date.now()
    const uploaded = await uploadVideoFile(best.file.path, { authData, fileName })
    ok('[video] uploaded', {
      animeId: input.animeId,
      episodeNumber: input.episodeNumber,
      bytes: uploaded.size,
      skipped: uploaded.skipped,
      ms: Date.now() - uploadStartedAt,
    })
    await markVideoReady(input.animeId, input.episodeNumber, episodeId, uploaded.mediaKey, best.probe)
    return {
      mediaKey: uploaded.mediaKey,
      probe: best.probe,
      skipped: uploaded.skipped,
      attempts,
    }
  } catch (error) {
    await markVideoFailed(input.animeId, input.episodeNumber, episodeId, errorMessage(error)).catch(() => {})
    throw error
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
