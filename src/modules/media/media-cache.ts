import { waitUntil } from 'cloudflare:workers'
import { MEDIA_CACHE_MAX_BYTES } from '@/server/config'

const MEDIA_CACHE_ORIGIN = 'https://media-cache-v2.nimeplay.internal'

export function mediaCache(): Cache | null {
  if (typeof caches === 'undefined') return null
  return (caches as unknown as { default?: Cache }).default ?? null
}

export async function mediaCacheKey(
  target: URL,
  range: string | undefined,
  megaKey: string | undefined,
): Promise<Request> {
  const input = `${target.toString()}\n${range ?? ''}\n${megaKey ?? ''}`
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  return new Request(`${MEDIA_CACHE_ORIGIN}/v3/${hash}`, { method: 'GET' })
}

export function putMediaCache(cache: Cache | null, key: Request | null, response: Response): void {
  if (!cache || !key) return
  if (response.status !== 200) return
  const length = Number(response.headers.get('content-length'))
  if (!Number.isFinite(length) || length <= 0 || length > MEDIA_CACHE_MAX_BYTES) return
  waitUntil(cache.put(key, response.clone()).catch(() => {}))
}
