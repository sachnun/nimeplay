import { and, desc, eq, inArray, or, sql } from 'drizzle-orm'
import { watchProgress } from '@/server/db/schema'
import { db } from '@/server/db/client'
import type { ProgressEpisodeRef, ProgressSaveItem } from '@/modules/progress/progress-input'
import type { ProgressLoadResult } from '@/shared/progress'
import type { WatchProgress } from '@/shared/types/player'

interface ProgressInsert {
  userId: string
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  latestEpisode: number | null
  updatedAt: Date
}

const PROGRESS_COLUMNS = {
  malId: watchProgress.malId,
  episodeNumber: watchProgress.episodeNumber,
  currentTime: watchProgress.currentTime,
  duration: watchProgress.duration,
  latestEpisode: watchProgress.latestEpisode,
  updatedAt: watchProgress.updatedAt,
}

type ProgressRow = {
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  latestEpisode: number | null
  updatedAt: Date
}

function toProgressData(rows: ProgressRow[]): WatchProgress[] {
  return rows.map(({ latestEpisode, updatedAt, ...row }) => ({
    ...row,
    ...(latestEpisode === null ? {} : { latestEpisode }),
    updatedAt: updatedAt.getTime(),
  }))
}

async function progressEtag(userId: string, malId?: number): Promise<string> {
  const condition =
    malId === undefined
      ? eq(watchProgress.userId, userId)
      : and(eq(watchProgress.userId, userId), eq(watchProgress.malId, malId))
  const [summary] = await db()
    .select({
      count: sql<string>`count(*)::text`,
      newest: sql<string>`coalesce((extract(epoch from max(${watchProgress.updatedAt})) * 1000)::bigint, 0)::text`,
    })
    .from(watchProgress)
    .where(condition)
  const parts = [summary?.count ?? '0', summary?.newest ?? '0']
  return `W/"${parts.join('-')}"`
}

export async function loadProgress(userId: string, etag: string | null): Promise<ProgressLoadResult> {
  const currentEtag = await progressEtag(userId)
  if (etag && etag === currentEtag) return { status: 'unchanged', etag: currentEtag }

  const rows = await db()
    .selectDistinctOn([watchProgress.malId], PROGRESS_COLUMNS)
    .from(watchProgress)
    .where(eq(watchProgress.userId, userId))
    .orderBy(watchProgress.malId, desc(watchProgress.episodeNumber), desc(watchProgress.updatedAt))

  return {
    status: 'data',
    data: toProgressData(rows).toSorted((a, b) => b.updatedAt - a.updatedAt),
    etag: currentEtag,
  }
}

export async function loadAnimeProgress(
  userId: string,
  malId: number,
  etag: string | null,
): Promise<ProgressLoadResult> {
  const currentEtag = await progressEtag(userId, malId)
  if (etag && etag === currentEtag) return { status: 'unchanged', etag: currentEtag }

  const rows = await db()
    .select(PROGRESS_COLUMNS)
    .from(watchProgress)
    .where(and(eq(watchProgress.userId, userId), eq(watchProgress.malId, malId)))
    .orderBy(desc(watchProgress.updatedAt))

  return { status: 'data', data: toProgressData(rows), etag: currentEtag }
}

export async function saveProgress(userId: string, items: ProgressSaveItem[]): Promise<void> {
  const rows = new Map<string, ProgressInsert>()
  for (const item of items) {
    const row: ProgressInsert = {
      userId,
      malId: item.malId,
      episodeNumber: item.episodeNumber,
      currentTime: item.currentTime,
      duration: item.duration,
      latestEpisode: item.latestEpisode,
      updatedAt: new Date(item.updatedAt),
    }
    rows.set(`${row.malId}:${row.episodeNumber}`, row)
  }
  if (rows.size === 0) return

  await db()
    .insert(watchProgress)
    .values([...rows.values()])
    .onConflictDoUpdate({
      target: [watchProgress.userId, watchProgress.malId, watchProgress.episodeNumber],
      set: {
        currentTime: sql`excluded.current_time`,
        duration: sql`excluded.duration`,
        latestEpisode: sql`excluded.latest_episode`,
        updatedAt: sql`excluded.updated_at`,
      },
      setWhere: sql`excluded.updated_at > ${watchProgress.updatedAt}`,
    })
}

export async function removeProgress(userId: string, malIds: number[]): Promise<void> {
  await db()
    .delete(watchProgress)
    .where(and(eq(watchProgress.userId, userId), inArray(watchProgress.malId, malIds)))
}

export async function removeEpisodeProgress(userId: string, episodes: ProgressEpisodeRef[]): Promise<void> {
  if (episodes.length === 0) return
  const matches = episodes.map(item =>
    and(eq(watchProgress.malId, item.malId), eq(watchProgress.episodeNumber, item.episodeNumber)),
  )
  await db()
    .delete(watchProgress)
    .where(and(eq(watchProgress.userId, userId), or(...matches)))
}

export async function clearProgress(userId: string): Promise<void> {
  await db().delete(watchProgress).where(eq(watchProgress.userId, userId))
}
