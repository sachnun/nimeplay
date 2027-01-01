import { describe, expect, test, vi } from 'vitest'
import { cacheKeyFor, hasSessionCookie, isCacheableRequest, withEdgeCache } from '@/server/edge-cache'

function createCache() {
  const store = new Map<string, Response>()
  const cache = {
    store,
    match: async (request: Request) => store.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => {
      store.set(request.url, response.clone())
    },
  }
  return { cache: cache as unknown as Cache, store }
}

function createContext() {
  const pending: Promise<unknown>[] = []
  return {
    pending,
    context: { waitUntil: (promise: Promise<unknown>) => void pending.push(promise) },
  }
}

function htmlRequest(url = 'https://nimeplay.web.id/anime/21', headers: Record<string, string> = {}) {
  return new Request(url, { headers: { accept: 'text/html', ...headers } })
}

describe('hasSessionCookie', () => {
  test('detects every session cookie name', () => {
    expect(
      hasSessionCookie(htmlRequest('https://nimeplay.web.id/', { cookie: 'sb-ryhtyjdtutsdwypyiysw-auth-token=x' })),
    ).toBe(true)
    expect(
      hasSessionCookie(
        htmlRequest('https://nimeplay.web.id/', { cookie: 'sb-ryhtyjdtutsdwypyiysw-auth-token.0=x' }),
      ),
    ).toBe(true)
    expect(
      hasSessionCookie(
        htmlRequest('https://nimeplay.web.id/', { cookie: '__Secure-sb-ryhtyjdtutsdwypyiysw-auth-token=x' }),
      ),
    ).toBe(true)
  })

  test('ignores requests without a session cookie', () => {
    expect(hasSessionCookie(htmlRequest())).toBe(false)
    expect(hasSessionCookie(htmlRequest('https://nimeplay.web.id/', { cookie: 'theme=dark' }))).toBe(false)
    expect(
      hasSessionCookie(
        htmlRequest('https://nimeplay.web.id/', { cookie: 'sb-ryhtyjdtutsdwypyiysw-auth-token-code-verifier=x' }),
      ),
    ).toBe(false)
    expect(hasSessionCookie(htmlRequest('https://nimeplay.web.id/', { cookie: 'neon-auth.session_token=x' }))).toBe(false)
  })
})

describe('isCacheableRequest', () => {
  test('accepts anonymous html navigations', () => {
    expect(isCacheableRequest(htmlRequest())).toBe(true)
  })

  test('rejects rsc, prefetch, non-html and private paths', () => {
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/', { rsc: '1' }))).toBe(false)
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/', { 'next-router-prefetch': '1' }))).toBe(false)
    expect(isCacheableRequest(new Request('https://nimeplay.web.id/', { headers: { accept: 'application/json' } }))).toBe(false)
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/history'))).toBe(false)
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/media/stream'))).toBe(false)
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/api/auth/session'))).toBe(false)
    expect(isCacheableRequest(htmlRequest('https://nimeplay.web.id/?__vinext_cache_key=x'))).toBe(false)
  })
})

describe('withEdgeCache', () => {
  test('keeps logged-in requests on the ssr path', async () => {
    const { cache, store } = createCache()
    const { context } = createContext()
    const render = vi.fn(() => new Response('<html>private</html>', { headers: { 'cache-control': 'private, no-store' } }))

    const response = await withEdgeCache(
      htmlRequest('https://nimeplay.web.id/anime/21', { cookie: 'sb-ryhtyjdtutsdwypyiysw-auth-token=x' }),
      context,
      render,
      cache,
    )

    expect(await response.text()).toContain('private')
    expect(render).toHaveBeenCalledOnce()
    expect(store.size).toBe(0)
  })

  test('serves repeated anonymous requests from cache', async () => {
    const { cache, store } = createCache()
    const { context, pending } = createContext()
    const render = vi.fn(
      () => new Response('<html>public</html>', { headers: { 'cache-control': 'public, s-maxage=300' } }),
    )

    const first = await withEdgeCache(htmlRequest(), context, render, cache)
    await Promise.all(pending)
    const second = await withEdgeCache(htmlRequest(), context, render, cache)

    expect(await first.text()).toContain('public')
    expect(await second.text()).toContain('public')
    expect(render).toHaveBeenCalledOnce()
    expect(store.size).toBe(1)
    expect(store.get('https://nimeplay.web.id/anime/21')?.headers.get('cache-control')).toBe('public, s-maxage=120')
  })

  test('does not cache errors, redirects or cookie-setting responses', async () => {
    const { cache, store } = createCache()
    const { context } = createContext()
    const responses = [
      new Response('boom', { status: 500 }),
      new Response(null, { status: 302, headers: { location: '/' } }),
      new Response('<html>auth</html>', { headers: { 'set-cookie': 'session=x', 'cache-control': 'public' } }),
      new Response('<html>private</html>', { headers: { 'cache-control': 'private, no-store' } }),
    ]

    for (const response of responses) {
      await withEdgeCache(htmlRequest(), context, () => response, cache)
    }

    expect(store.size).toBe(0)
  })

  test('normalizes the cache key to the url', () => {
    const key = cacheKeyFor(htmlRequest('https://nimeplay.web.id/anime/21?page=2', { cookie: 'x=y' }))
    expect(key.url).toBe('https://nimeplay.web.id/anime/21?page=2')
    expect([...key.headers.keys()]).toEqual([])
  })
})
