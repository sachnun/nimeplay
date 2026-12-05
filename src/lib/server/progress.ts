import { and, desc, eq, sql } from 'drizzle-orm'
import { authSession } from '#lib/auth/server'
import { watchProgress } from './database/schema'
import { db } from './utils/db'

export const MAX_PROGRESS_ITEMS = 500

interface ProgressInput {
  malId?: unknown
  episodeNumber?: unknown
  currentTime?: unknown
  duration?: unknown
  latestEpisode?: unknown
  updatedAt?: unknown
}

interface ProgressRow {
  userId: string
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  latestEpisode: number | null
  updatedAt: number
}

function toRow(userId: string, input: ProgressInput): ProgressRow | null {
  const malId = Number(input.malId)
  const episodeNumber = Number(input.episodeNumber)
  const currentTime = Number(input.currentTime)
  const duration = Number(input.duration)
  const updatedAt = Number(input.updatedAt)
  if (!Number.isInteger(malId) || malId <= 0) return null
  if (!Number.isInteger(episodeNumber) || episodeNumber <= 0) return null
  if (!Number.isFinite(currentTime) || currentTime < 0) return null
  if (!Number.isFinite(duration) || duration <= 0) return null
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return null
  const latestEpisode = input.latestEpisode == null ? null : Number(input.latestEpisode)
  return {
    userId,
    malId,
    episodeNumber,
    currentTime,
    duration,
    latestEpisode: Number.isInteger(latestEpisode) ? latestEpisode : null,
    updatedAt: Math.floor(updatedAt),
  }
}

export async function currentUserId(): Promise<string | null> {
  try {
    const session = await authSession()
    return session?.user?.id ?? null
  } catch {
    return null
  }
}

export async function loadProgress(userId: string) {
  return db()
    .select()
    .from(watchProgress)
    .where(eq(watchProgress.userId, userId))
    .orderBy(desc(watchProgress.updatedAt))
}

export async function saveProgress(userId: string, items: unknown[]): Promise<void> {
  const rows = new Map<string, ProgressRow>()
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const row = toRow(userId, item as ProgressInput)
    if (row) rows.set(`${row.malId}:${row.episodeNumber}`, row)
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

export async function clearProgress(userId: string): Promise<void> {
  await db().delete(watchProgress).where(eq(watchProgress.userId, userId))
}

export async function removeProgress(userId: string, malId: number): Promise<void> {
  await db()
    .delete(watchProgress)
    .where(and(eq(watchProgress.userId, userId), eq(watchProgress.malId, malId)))
}
