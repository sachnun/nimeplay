const SESSION_COOKIE_PATTERN = /(?:^|;\s*)(?:__Secure-)?sb-[^=;\s]+-auth-token(?:\.\d+)?=/

const EDGE_CACHE_SECONDS = 120
const EDGE_CACHE_CONTROL = `public, s-maxage=${EDGE_CACHE_SECONDS}`

interface EdgeCacheContext {
  waitUntil(promise: Promise<unknown>): void
}

export function hasSessionCookie(request: Request): boolean {
  const cookie = request.headers.get('cookie')
  return cookie !== null && SESSION_COOKIE_PATTERN.test(cookie)
}

export function isCacheableRequest(request: Request): boolean {
  if (request.method !== 'GET') return false
  if (request.headers.has('rsc')) return false
  if (request.headers.has('next-router-prefetch')) return false
  if (request.headers.has('next-router-state-tree')) return false
  const url = new URL(request.url)
  if (url.searchParams.has('__vinext_cache_key')) return false
  if (url.pathname === '/history') return false
  if (url.pathname.startsWith('/media/') || url.pathname.startsWith('/api/')) return false
  return (request.headers.get('accept') ?? '').includes('text/html')
}

export function isCacheableResponse(response: Response): boolean {
  if (response.status !== 200) return false
  if (response.headers.has('set-cookie')) return false
  const cacheControl = response.headers.get('cache-control') ?? ''
  return !/no-store|private/i.test(cacheControl)
}

export function cacheKeyFor(request: Request): Request {
  return new Request(new URL(request.url).toString(), { method: 'GET' })
}

function defaultCache(): Cache {
  return (caches as unknown as { default: Cache }).default
}

export async function withEdgeCache(
  request: Request,
  ctx: EdgeCacheContext,
  render: () => Response | Promise<Response>,
  cache: Cache = defaultCache(),
): Promise<Response> {
  if (hasSessionCookie(request) || !isCacheableRequest(request)) return render()

  const key = cacheKeyFor(request)
  const cached = await cache.match(key)
  if (cached) return cached

  const response = await render()
  if (!isCacheableResponse(response)) return response

  const copy = response.clone()
  copy.headers.set('cache-control', EDGE_CACHE_CONTROL)
  copy.headers.delete('set-cookie')
  ctx.waitUntil(cache.put(key, copy).catch(() => {}))
  return response
}
