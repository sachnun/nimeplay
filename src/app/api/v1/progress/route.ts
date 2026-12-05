import { and, desc, eq, sql } from 'drizzle-orm'
import { authSession } from '#lib/auth/server'
import { watchProgress } from '#lib/server/database/schema'
import { db } from '#lib/server/utils/db'

export const dynamic = 'force-dynamic'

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

async function currentUserId(): Promise<string | null> {
  try {
    const session = await authSession()
    return session?.user?.id ?? null
  } catch {
    return null
  }
}

function unauthorized(): Response {
  return Response.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function GET(): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  try {
    const rows = await db()
      .select()
      .from(watchProgress)
      .where(eq(watchProgress.userId, userId))
      .orderBy(desc(watchProgress.updatedAt))
    return Response.json({ data: rows })
  } catch {
    return Response.json({ error: 'Failed to load progress' }, { status: 500 })
  }
}

export async function PUT(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  const body = (await request.json().catch(() => null)) as { items?: unknown } | null
  if (!body || !Array.isArray(body.items)) return Response.json({ error: 'Invalid body' }, { status: 400 })
  if (body.items.length > 500) return Response.json({ error: 'Too many items' }, { status: 400 })

  const rows = new Map<string, ProgressRow>()
  for (const item of body.items) {
    if (!item || typeof item !== 'object') continue
    const row = toRow(userId, item as ProgressInput)
    if (row) rows.set(`${row.malId}:${row.episodeNumber}`, row)
  }
  if (rows.size === 0) return Response.json({ ok: true })

  try {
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
    return Response.json({ ok: true })
  } catch {
    return Response.json({ error: 'Failed to save progress' }, { status: 500 })
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  const url = new URL(request.url)
  const malId = Number(url.searchParams.get('malId'))
  try {
    if (url.searchParams.get('all') === '1') {
      await db().delete(watchProgress).where(eq(watchProgress.userId, userId))
      return Response.json({ ok: true })
    }
    if (Number.isInteger(malId) && malId > 0) {
      await db()
        .delete(watchProgress)
        .where(and(eq(watchProgress.userId, userId), eq(watchProgress.malId, malId)))
      return Response.json({ ok: true })
    }
    return Response.json({ error: 'Invalid body' }, { status: 400 })
  } catch {
    return Response.json({ error: 'Failed to delete progress' }, { status: 500 })
  }
}
