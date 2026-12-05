import openNextWorker from './.open-next/worker.js'

const FRESH_TTL_MS = 300_000
const STORE_TTL_SECONDS = 604_800
const STAMP_HEADER = 'x-page-cached-at'
const STATE_HEADER = 'x-page-cache'
const HTML_TYPE = 'text/html'
const SKIP_PREFIXES = ['/_next/', '/api/', '/media/', '/docs']

interface PageCacheEnv {
  PAGE_CACHE_VERSION?: string
  [key: string]: unknown
}

function pageCache(): Cache | null {
  const holder = globalThis as unknown as { caches?: { default?: Cache } }
  return holder.caches?.default ?? null
}

function isPageRequest(request: Request): boolean {
  if (request.method !== 'GET') return false
  if (request.headers.has('rsc') || request.headers.has('next-router-state-tree')) return false
  const url = new URL(request.url)
  if (url.search) return false
  return !SKIP_PREFIXES.some(prefix => url.pathname.startsWith(prefix))
}

function keyFor(request: Request, version: string): Request {
  const url = new URL(request.url)
  return new Request(`https://page-cache.nimeplay.internal/${version}${url.pathname}`)
}

function isFresh(response: Response): boolean {
  const stamp = Number(response.headers.get(STAMP_HEADER) ?? 0)
  return stamp > 0 && Date.now() - stamp < FRESH_TTL_MS
}

function mark(response: Response, state: 'hit' | 'stale'): Response {
  const headers = new Headers(response.headers)
  headers.set(STATE_HEADER, state)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

async function store(cache: Cache, key: Request, response: Response): Promise<void> {
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok || !type.startsWith(HTML_TYPE)) return
  if (response.headers.has('set-cookie')) return
  const headers = new Headers(response.headers)
  headers.set(STAMP_HEADER, String(Date.now()))
  headers.set(STATE_HEADER, 'store')
  headers.set('cache-control', `public, max-age=${STORE_TTL_SECONDS}`)
  await cache.put(key, new Response(response.body, { status: response.status, headers }))
}

export default {
  async fetch(request: Request, env: PageCacheEnv, ctx: ExecutionContext): Promise<Response> {
    const cache = pageCache()
    if (!cache || !isPageRequest(request)) return openNextWorker.fetch(request, env, ctx)

    const key = keyFor(request, env.PAGE_CACHE_VERSION ?? 'dev')
    const cached = await cache.match(key)
    if (cached && isFresh(cached)) return mark(cached, 'hit')

    const response = await openNextWorker.fetch(request, env, ctx)
    if (response.status >= 500) {
      if (!cached) return response
      ctx.waitUntil(store(cache, key, cached.clone()).catch(() => undefined))
      return mark(cached, 'stale')
    }
    if (response.ok) ctx.waitUntil(store(cache, key, response.clone()).catch(() => undefined))
    return response
  },
}
