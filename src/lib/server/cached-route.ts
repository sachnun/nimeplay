import { coalesce, edgeCacheKey, readEdgeCache, writeEdgeCache } from './utils/edge-cache'

export function cacheKey(request: Request): URL {
  const url = new URL(request.url)
  url.search = ''
  return url
}

export async function withKeyedEdgeCache(
  key: URL,
  header: string,
  produce: () => Promise<Response>,
): Promise<Response> {
  const hit = await readEdgeCache(key)
  if (hit) return hit

  return coalesce(key.href, async () => {
    const response = await produce()
    if (!response.headers.has('cache-control')) response.headers.set('cache-control', header)
    await writeEdgeCache(key, edgeCacheKey(key), response)
    return response
  })
}
