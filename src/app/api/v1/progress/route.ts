import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { authSession } from '#lib/auth/server'
import { watchProgress } from '#lib/server/database/schema'
import { db } from '#lib/server/utils/db'

export const dynamic = 'force-dynamic'

const MAX_ITEMS = 500
const MAX_REMOVALS = 200
const MAX_SECONDS = 1e7
const NO_STORE = { 'cache-control': 'private, no-store' } as const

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

type ProgressInsert = Omit<ProgressRow, 'updatedAt'> & { updatedAt: Date }

const PROGRESS_COLUMNS = {
  userId: watchProgress.userId,
  malId: watchProgress.malId,
  episodeNumber: watchProgress.episodeNumber,
  currentTime: watchProgress.currentTime,
  duration: watchProgress.duration,
  latestEpisode: watchProgress.latestEpisode,
  updatedAt: watchProgress.updatedAt,
}

function toRow(userId: string, input: ProgressInput): ProgressInsert | null {
  const malId = Number(input.malId)
  const episodeNumber = Number(input.episodeNumber)
  const currentTime = Number(input.currentTime)
  const duration = Number(input.duration)
  const updatedAt = Number(input.updatedAt)
  if (!Number.isInteger(malId) || malId <= 0) return null
  if (!Number.isInteger(episodeNumber) || episodeNumber <= 0) return null
  if (!Number.isFinite(currentTime) || currentTime < 0 || currentTime > MAX_SECONDS) return null
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS) return null
  const timestamp = Math.floor(updatedAt)
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return null
  const latestEpisode = input.latestEpisode == null ? null : Number(input.latestEpisode)
  return {
    userId,
    malId,
    episodeNumber,
    currentTime,
    duration,
    latestEpisode: Number.isInteger(latestEpisode) ? latestEpisode : null,
    updatedAt: new Date(timestamp),
  }
}

function parseRemovals(params: URLSearchParams): number[] {
  const ids = new Set<number>()
  const raw = [...params.getAll('malId'), ...(params.get('malIds') ?? '').split(',')]
  for (const value of raw) {
    const malId = Number(value)
    if (Number.isInteger(malId) && malId > 0) ids.add(malId)
    if (ids.size >= MAX_REMOVALS) break
  }
  return [...ids]
}

async function currentUserId(): Promise<string | null> {
  try {
    const session = await authSession()
    return session?.user?.id ?? null
  } catch {
    return null
  }
}

async function progressEtag(userId: string): Promise<string> {
  const [summary] = await db()
    .select({
      count: sql<string>`count(*)::text`,
      newest: sql<string>`coalesce((extract(epoch from max(${watchProgress.updatedAt})) * 1000)::bigint, 0)::text`,
    })
    .from(watchProgress)
    .where(eq(watchProgress.userId, userId))
  const parts = [summary?.count ?? '0', summary?.newest ?? '0']
  return `W/"${parts.join('-')}"`
}

function unauthorized(): Response {
  return Response.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
}

function ok(): Response {
  return Response.json({ ok: true }, { headers: NO_STORE })
}

export async function GET(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  try {
    const etag = await progressEtag(userId)
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: { etag, ...NO_STORE } })
    }
    const rows = await db()
      .select(PROGRESS_COLUMNS)
      .from(watchProgress)
      .where(eq(watchProgress.userId, userId))
      .orderBy(desc(watchProgress.updatedAt))
    const data: ProgressRow[] = rows.map(row => ({ ...row, updatedAt: row.updatedAt.getTime() }))
    return Response.json({ data }, { headers: { etag, ...NO_STORE } })
  } catch {
    return Response.json({ error: 'Failed to load progress' }, { status: 500, headers: NO_STORE })
  }
}

export async function PUT(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  const body = (await request.json().catch(() => null)) as { items?: unknown } | null
  if (!body || !Array.isArray(body.items)) {
    return Response.json({ error: 'Invalid body' }, { status: 400, headers: NO_STORE })
  }
  if (body.items.length > MAX_ITEMS) {
    return Response.json({ error: 'Too many items' }, { status: 400, headers: NO_STORE })
  }

  const rows = new Map<string, ProgressInsert>()
  for (const item of body.items) {
    if (!item || typeof item !== 'object') continue
    const row = toRow(userId, item as ProgressInput)
    if (row) rows.set(`${row.malId}:${row.episodeNumber}`, row)
  }
  if (rows.size === 0) return ok()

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
    return ok()
  } catch {
    return Response.json({ error: 'Failed to save progress' }, { status: 500, headers: NO_STORE })
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  const url = new URL(request.url)
  try {
    if (url.searchParams.get('all') === '1') {
      await db().delete(watchProgress).where(eq(watchProgress.userId, userId))
      return ok()
    }
    const malIds = parseRemovals(url.searchParams)
    if (malIds.length === 0) {
      return Response.json({ error: 'Invalid body' }, { status: 400, headers: NO_STORE })
    }
    await db()
      .delete(watchProgress)
      .where(and(eq(watchProgress.userId, userId), inArray(watchProgress.malId, malIds)))
    return ok()
  } catch {
    return Response.json({ error: 'Failed to delete progress' }, { status: 500, headers: NO_STORE })
  }
}
