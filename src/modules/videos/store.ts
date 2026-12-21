import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { episodeVideos, type EpisodeVideoRow } from '@/server/db/schema'
import type { VideoProbe } from './probe'
import { sanitizeErrorMessage } from './errors'

export async function listReadyEpisodeNumbers(animeId: number): Promise<number[]> {
  const rows = await db()
    .select({ number: episodeVideos.episodeNumber })
    .from(episodeVideos)
    .where(
      and(
        eq(episodeVideos.animeId, animeId),
        eq(episodeVideos.status, 'ready'),
        isNotNull(episodeVideos.gphotoMediaKey),
      ),
    )
  return rows.map(row => row.number).toSorted((a, b) => a - b)
}

export async function findReadyVideo(animeId: number, episodeNumber: number): Promise<EpisodeVideoRow | null> {
  const [row] = await db()
    .select()
    .from(episodeVideos)
    .where(
      and(
        eq(episodeVideos.animeId, animeId),
        eq(episodeVideos.episodeNumber, episodeNumber),
        eq(episodeVideos.status, 'ready'),
      ),
    )
    .limit(1)
  return row ?? null
}

export async function markVideoProcessing(
  animeId: number,
  episodeNumber: number,
  episodeId: number | null,
): Promise<void> {
  await db()
    .insert(episodeVideos)
    .values({ animeId, episodeNumber, episodeId, status: 'processing', attempts: 1 })
    .onConflictDoUpdate({
      target: [episodeVideos.animeId, episodeVideos.episodeNumber],
      set: {
        status: 'processing',
        episodeId,
        attempts: sql`${episodeVideos.attempts} + 1`,
        lastError: null,
        updatedAt: new Date(),
      },
    })
}

export async function markVideoReady(
  animeId: number,
  episodeNumber: number,
  episodeId: number | null,
  mediaKey: string,
  probe: VideoProbe,
): Promise<void> {
  const now = new Date()
  await db()
    .insert(episodeVideos)
    .values({
      animeId,
      episodeNumber,
      episodeId,
      status: 'ready',
      gphotoMediaKey: mediaKey,
      width: probe.width,
      height: probe.height,
      bitrateKbps: probe.bitrateKbps,
      durationMs: probe.durationMs,
      sizeBytes: probe.sizeBytes,
      videoCodec: probe.videoCodec,
      audioCodec: probe.audioCodec,
      fps: probe.fps,
      qualityLabel: probe.qualityLabel,
      lastError: null,
      readyAt: now,
    })
    .onConflictDoUpdate({
      target: [episodeVideos.animeId, episodeVideos.episodeNumber],
      set: {
        status: 'ready',
        episodeId,
        gphotoMediaKey: mediaKey,
        width: probe.width,
        height: probe.height,
        bitrateKbps: probe.bitrateKbps,
        durationMs: probe.durationMs,
        sizeBytes: probe.sizeBytes,
        videoCodec: probe.videoCodec,
        audioCodec: probe.audioCodec,
        fps: probe.fps,
        qualityLabel: probe.qualityLabel,
        lastError: null,
        readyAt: now,
        updatedAt: now,
      },
    })
}

export async function markVideoFailed(
  animeId: number,
  episodeNumber: number,
  episodeId: number | null,
  message: string,
): Promise<void> {
  await db()
    .insert(episodeVideos)
    .values({
      animeId,
      episodeNumber,
      episodeId,
      status: 'failed',
      attempts: 1,
      lastError: sanitizeErrorMessage(message),
    })
    .onConflictDoUpdate({
      target: [episodeVideos.animeId, episodeVideos.episodeNumber],
      set: {
        status: 'failed',
        episodeId,
        lastError: sanitizeErrorMessage(message),
        updatedAt: new Date(),
      },
    })
}
