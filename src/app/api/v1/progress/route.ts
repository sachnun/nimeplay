import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { Schema } from 'effect'
import { Etag } from 'effect/http'
import { authSession } from '@/server/auth/server'
import { watchProgress } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { decode, MalIdParam } from '@/server/http/validate'
import { PROGRESS_MAX_ITEMS, PROGRESS_MAX_REMOVALS } from '@/shared/progress'

export const dynamic = 'force-dynamic'

const MAX_SECONDS = 1e7
const NO_STORE = { 'cache-control': 'private, no-store' } as const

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

const coercedNumber = Schema.Union([Schema.Finite, Schema.FiniteFromString])

const positiveInt = coercedNumber.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const progressBody = Schema.Struct({ items: Schema.Array(Schema.Unknown) })

const progressItem = Schema.Struct({
  malId: positiveInt,
  episodeNumber: positiveInt,
  currentTime: coercedNumber.pipe(
    Schema.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(MAX_SECONDS)),
  ),
  duration: coercedNumber.pipe(Schema.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(MAX_SECONDS))),
  updatedAt: coercedNumber.pipe(
    Schema.check(Schema.isGreaterThanOrEqualTo(1), Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)),
  ),
  latestEpisode: Schema.optionalKey(Schema.Unknown),
})

const PROGRESS_COLUMNS = {
  userId: watchProgress.userId,
  malId: watchProgress.malId,
  episodeNumber: watchProgress.episodeNumber,
  currentTime: watchProgress.currentTime,
  duration: watchProgress.duration,
  latestEpisode: watchProgress.latestEpisode,
  updatedAt: watchProgress.updatedAt,
}

function toRow(userId: string, raw: unknown): ProgressInsert | null {
  const item = decode(progressItem, raw)
  if (!item) return null
  const latestEpisode = item.latestEpisode == null ? null : Number(item.latestEpisode)
  return {
    userId,
    malId: item.malId,
    episodeNumber: item.episodeNumber,
    currentTime: item.currentTime,
    duration: item.duration,
    latestEpisode: Number.isInteger(latestEpisode) ? latestEpisode : null,
    updatedAt: new Date(Math.floor(item.updatedAt)),
  }
}

function parseRemovals(params: URLSearchParams): number[] {
  const ids = new Set<number>()
  const raw = [...params.getAll('malId'), ...(params.get('malIds') ?? '').split(',')]
  for (const value of raw) {
    const malId = decode(MalIdParam, value)
    if (malId === null) continue
    ids.add(malId)
    if (ids.size >= PROGRESS_MAX_REMOVALS) break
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
  return Etag.toString({ _tag: 'Weak', value: parts.join('-') })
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
  const body = decode(progressBody, await request.json().catch(() => null))
  if (!body) return Response.json({ error: 'Invalid body' }, { status: 400, headers: NO_STORE })
  if (body.items.length > PROGRESS_MAX_ITEMS) {
    return Response.json({ error: 'Too many items' }, { status: 400, headers: NO_STORE })
  }

  const rows = new Map<string, ProgressInsert>()
  for (const item of body.items) {
    const row = toRow(userId, item)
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
