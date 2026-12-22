import { and, eq, isNotNull } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { episodeVideos, type EpisodeVideoRow } from '@/server/db/schema'
import type { VideoProbe } from './probe'

export async function listReadyEpisodeNumbers(animeId: number): Promise<number[]> {
  const rows = await db()
    .select({ number: episodeVideos.episodeNumber })
    .from(episodeVideos)
    .where(and(eq(episodeVideos.animeId, animeId), isNotNull(episodeVideos.gphotoMediaKey)))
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
        isNotNull(episodeVideos.gphotoMediaKey),
      ),
    )
    .limit(1)
  return row ?? null
}

export async function markVideoReady(
  animeId: number,
  episodeNumber: number,
  episodeId: number | null,
  mediaKey: string,
  probe: VideoProbe,
): Promise<void> {
  await db()
    .insert(episodeVideos)
    .values({
      animeId,
      episodeNumber,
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
    })
    .onConflictDoUpdate({
      target: [episodeVideos.animeId, episodeVideos.episodeNumber],
      set: {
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
        updatedAt: new Date(),
      },
    })
}
