import { edgeCacheKey, readEdgeCache, writeEdgeCache } from './utils/edge-cache'

export async function withEdgeCache(
  request: Request,
  header: string,
  produce: () => Promise<Response>,
): Promise<Response> {
  const url = new URL(request.url)
  const hit = await readEdgeCache(url)
  if (hit) return hit

  const response = await produce()
  if (!response.headers.has('cache-control')) response.headers.set('cache-control', header)
  await writeEdgeCache(url, request, response)
  return response
}

export async function withKeyedEdgeCache(
  key: URL,
  header: string,
  produce: () => Promise<Response>,
): Promise<Response> {
  const hit = await readEdgeCache(key)
  if (hit) return hit

  const response = await produce()
  if (!response.headers.has('cache-control')) response.headers.set('cache-control', header)
  await writeEdgeCache(key, edgeCacheKey(key), response)
  return response
}
