import {
  MAX_PROGRESS_ITEMS,
  clearProgress,
  currentUserId,
  loadProgress,
  removeProgress,
  saveProgress,
} from '#lib/server/progress'

export const dynamic = 'force-dynamic'

function unauthorized(): Response {
  return Response.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function GET(): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  try {
    return Response.json({ data: await loadProgress(userId) })
  } catch {
    return Response.json({ error: 'Failed to load progress' }, { status: 500 })
  }
}

export async function PUT(request: Request): Promise<Response> {
  const userId = await currentUserId()
  if (!userId) return unauthorized()
  const body = (await request.json().catch(() => null)) as { items?: unknown } | null
  if (!body || !Array.isArray(body.items)) return Response.json({ error: 'Invalid body' }, { status: 400 })
  if (body.items.length > MAX_PROGRESS_ITEMS) return Response.json({ error: 'Too many items' }, { status: 400 })

  try {
    await saveProgress(userId, body.items)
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
      await clearProgress(userId)
      return Response.json({ ok: true })
    }
    if (Number.isInteger(malId) && malId > 0) {
      await removeProgress(userId, malId)
      return Response.json({ ok: true })
    }
    return Response.json({ error: 'Invalid body' }, { status: 400 })
  } catch {
    return Response.json({ error: 'Failed to delete progress' }, { status: 500 })
  }
}
