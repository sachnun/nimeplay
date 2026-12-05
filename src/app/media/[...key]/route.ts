import { getCachedMedia, isValidMediaKey } from '#lib/server/utils/media'
import { cacheKey, withKeyedEdgeCache } from '#lib/server/cached-route'
import { jsonError } from '#lib/server/http'


export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }): Promise<Response> {
  const key = (await params).key.join('/')
  if (!key) return jsonError(400, 'Missing media key')
  if (!isValidMediaKey(key)) return jsonError(404, 'Not found')

  return withKeyedEdgeCache(cacheKey(request), 'public, max-age=31536000, immutable', async () => {
    const cached = await getCachedMedia(key)
    if (!cached) return jsonError(404, 'Not found')

    const headers: Record<string, string> = {
      'Content-Type': cached.contentType,
    }
    if (cached.etag) headers.ETag = cached.etag
    return new Response(cached.body, { headers })
  })
}
