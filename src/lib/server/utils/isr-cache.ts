import { computeCacheKey, FALLBACK_BUILD_ID } from '@opennextjs/cloudflare/overrides/internal'

const ENTRY_ORIGIN = 'https://incremental-cache.nimeplay.internal'
const ENTRY_TTL_SECONDS = 86400
const ENTRY_TTL_MS = 600_000
const CACHE_PREFIX = 'incremental-cache'

type CacheEntryType = 'cache' | 'fetch' | 'composable'

interface StoredEntry {
  value: unknown
  lastModified: number
}

interface WorkersCache {
  match(input: string): Promise<Response | undefined>
  put(input: string, response: Response): Promise<void>
  delete(input: string): Promise<boolean>
}

function edgeCache(): WorkersCache | undefined {
  return (globalThis as { caches?: { default?: WorkersCache } }).caches?.default
}

function entryUrl(key: string, cacheType: CacheEntryType): string {
  const buildId = process.env.OPEN_NEXT_BUILD_ID ?? FALLBACK_BUILD_ID
  const computed = computeCacheKey(key, { cacheType, buildId, prefix: CACHE_PREFIX })
  return `${ENTRY_ORIGIN}/${computed}`
}

const isrCache = {
  name: 'cf-cache-api-incremental-cache',

  async get(key: string, cacheType: CacheEntryType = 'cache'): Promise<StoredEntry | null> {
    const cache = edgeCache()
    if (!cache) return null

    try {
      const response = await cache.match(entryUrl(key, cacheType))
      if (!response) return null

      const entry = (await response.json()) as StoredEntry
      if (!entry || typeof entry.lastModified !== 'number') return null
      if (Date.now() - entry.lastModified > ENTRY_TTL_MS) return null
      return { value: entry.value, lastModified: Date.now() }
    } catch {
      return null
    }
  },

  async set(key: string, value: unknown, cacheType: CacheEntryType = 'cache'): Promise<void> {
    const cache = edgeCache()
    if (!cache) return

    try {
      const body = JSON.stringify({ value, lastModified: Date.now() })
      const headers = { 'content-type': 'application/json', 'cache-control': `public, max-age=${ENTRY_TTL_SECONDS}` }
      await cache.put(entryUrl(key, cacheType), new Response(body, { headers }))
    } catch {}
  },

  async delete(key: string): Promise<void> {
    const cache = edgeCache()
    if (!cache) return

    try {
      await cache.delete(entryUrl(key, 'cache'))
    } catch {}
  },
}

export default isrCache
