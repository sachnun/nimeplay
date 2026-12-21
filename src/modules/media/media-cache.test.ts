import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const waiting = vi.hoisted(() => [] as Promise<unknown>[])

vi.mock('cloudflare:workers', () => ({
  waitUntil: (promise: Promise<unknown>) => {
    waiting.push(promise)
  },
}))

import { MEDIA_CACHE_MAX_BYTES } from '@/server/config'
import { mediaCache, mediaCacheKey, putMediaCache } from '@/modules/media/media-cache'

beforeEach(() => {
  waiting.length = 0
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('mediaCache', () => {
  test('returns null outside the Cloudflare runtime', () => {
    vi.stubGlobal('caches', undefined)
    expect(mediaCache()).toBeNull()
  })

  test('returns the default cache when available', () => {
    const cache = { match: vi.fn(), put: vi.fn() } as unknown as Cache
    vi.stubGlobal('caches', { default: cache })
    expect(mediaCache()).toBe(cache)
  })
})

describe('mediaCacheKey', () => {
  test('hashes the target, range and mega key into a stable request', async () => {
    const target = new URL('https://cdn.example/v.mp4')
    const first = await mediaCacheKey(target, 'bytes=0-1', undefined)
    const again = await mediaCacheKey(target, 'bytes=0-1', undefined)
    const ranged = await mediaCacheKey(target, 'bytes=2-3', undefined)
    const mega = await mediaCacheKey(target, 'bytes=0-1', 'mega')

    expect(first.method).toBe('GET')
    expect(first.url).toMatch(/^https:\/\/media-cache-v2\.nimeplay\.internal\/v3\/[0-9a-f]{64}$/)
    expect(again.url).toBe(first.url)
    expect(ranged.url).not.toBe(first.url)
    expect(mega.url).not.toBe(first.url)
  })
})

function cacheWithPut(put = vi.fn(async () => {})) {
  return { cache: { put } as unknown as Cache, put }
}

function responseWithLength(length: string): Response {
  return new Response(new Uint8Array(1), { status: 200, headers: { 'content-length': length } })
}

describe('putMediaCache', () => {
  test('stores cacheable 200 responses through waitUntil', async () => {
    const { cache, put } = cacheWithPut()
    const key = new Request('https://cache.test/key')
    const response = new Response(new Uint8Array(10), {
      status: 200,
      headers: { 'content-length': '10' },
    })

    putMediaCache(cache, key, response)

    expect(put).toHaveBeenCalledTimes(1)
    expect(waiting).toHaveLength(1)
    await Promise.all(waiting)
  })

  test('skips missing cache, key, invalid status and unusable lengths', () => {
    const { cache, put } = cacheWithPut()
    const key = new Request('https://cache.test/key')

    putMediaCache(null, key, responseWithLength('10'))
    putMediaCache(cache, null, responseWithLength('10'))
    putMediaCache(cache, key, new Response(new Uint8Array(1), { status: 206, headers: { 'content-length': '10' } }))
    putMediaCache(cache, key, new Response(null, { status: 200 }))
    putMediaCache(cache, key, responseWithLength('0'))
    putMediaCache(cache, key, responseWithLength(String(MEDIA_CACHE_MAX_BYTES + 1)))

    expect(put).not.toHaveBeenCalled()
  })
})
