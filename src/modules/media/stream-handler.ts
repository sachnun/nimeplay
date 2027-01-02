import { env } from 'cloudflare:workers'
import { streamGphotoResponse } from '@/modules/gphoto/stream'
import { openStreamRequest } from '@/modules/media/stream'
import { allowsStreamRequest } from '@/modules/media/stream-guard'
import { jsonError } from '@/server/http/responses'
import { RANGEABLE_MEDIA } from '@/shared/utils/media'
import { MEDIA_WINDOW_BYTES, MEGA_WINDOW_BYTES } from '@/server/config'
import { buildHeaders, fetchWithRetry, needsReferer, parseTarget, upstreamTotal } from '@/modules/media/media-upstream'
import { limitPartial, normalizeRange, parseRange, rangedResponse } from '@/modules/media/media-range'
import { mediaCache, mediaCacheKey, putMediaCache } from '@/modules/media/media-cache'
import {
  finalize,
  finalizeMedia,
  isPlaylistResponse,
  isPlaylistUrl,
  mediaContentType,
  respondMega,
  sendFile,
  sendPlaylist,
} from '@/modules/media/media-response'

interface RateLimiter {
  limit(input: { key: string }): Promise<{ success: boolean }>
}

async function isRateLimited(request: Request): Promise<boolean> {
  const limiter = (env as { STREAM_RATE_LIMIT?: RateLimiter }).STREAM_RATE_LIMIT
  if (!limiter) return false
  const key = request.headers.get('cf-connecting-ip') ?? 'anonymous'
  const { success } = await limiter.limit({ key }).catch(() => ({ success: true }))
  return !success
}

export async function streamResponse(request: Request, token: string): Promise<Response> {
  if (!token) return finalize(jsonError(400, 'Missing stream token'), 'no-store')
  if (!allowsStreamRequest(request)) return finalize(jsonError(403, 'Stream request is not allowed'), 'no-store')
  if (await isRateLimited(request)) {
    const limited = jsonError(429, 'Too many requests')
    limited.headers.set('retry-after', '60')
    return finalize(limited, 'no-store')
  }

  const streamRequest = await openStreamRequest(token)
  if (!streamRequest) return finalize(jsonError(403, 'Invalid or expired stream token'), 'no-store')
  if (streamRequest.gphoto) return streamGphotoResponse(request, streamRequest)

  const target = parseTarget(streamRequest.url)
  if (!target) return finalize(jsonError(400, 'Invalid stream URL'), 'no-store')

  const customHeaders = Object.keys(streamRequest.headers).length > 0
  const directFile =
    !streamRequest.megaKey &&
    !customHeaders &&
    !isPlaylistUrl(target) &&
    RANGEABLE_MEDIA.test(target.pathname) &&
    !needsReferer(target.toString())
  if (directFile) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.toString(),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    })
  }

  const windowBytes = streamRequest.megaKey ? MEGA_WINDOW_BYTES : MEDIA_WINDOW_BYTES
  const range =
    normalizeRange(request.headers.get('range') || undefined, windowBytes) ??
    (RANGEABLE_MEDIA.test(target.pathname) ? `bytes=0-${windowBytes - 1}` : undefined)
  const cache = isPlaylistUrl(target) || range ? null : mediaCache()
  const cacheKey = cache ? await mediaCacheKey(target, range, streamRequest.megaKey) : null
  const cached = cacheKey ? await cache?.match(cacheKey) : undefined
  if (cached) return cached

  if (streamRequest.megaKey) {
    const upstream = await respondMega(streamRequest.megaKey, target, range)
    if (upstream.status !== 200 && upstream.status !== 206) return finalize(upstream, 'no-store')
    const mega = finalizeMedia(upstream)
    putMediaCache(cache, cacheKey, mega)
    return mega
  }

  const res = await fetchWithRetry(target, buildHeaders(target, range, streamRequest.headers))
  if (!res || (!res.ok && res.status !== 206)) {
    console.error('stream upstream failed', { host: target.hostname, status: res?.status ?? null })
    await res?.body?.cancel().catch(() => {})
    return finalize(jsonError(502, 'Failed to fetch stream'), 'no-store')
  }

  const contentType = mediaContentType(res.headers.get('content-type'), target)
  if (isPlaylistUrl(target) || isPlaylistResponse(contentType)) {
    return finalize(await sendPlaylist(res, target, contentType), 'public, max-age=15')
  }
  const partial = res.status === 206 ? limitPartial(res, windowBytes, contentType) : null
  if (partial) {
    return finalizeMedia(partial)
  }
  const rangeSpec = parseRange(range)
  if (res.status === 200 && rangeSpec) {
    const length = Number(res.headers.get('content-length'))
    const total = Number.isFinite(length) && length > 0 ? length : await upstreamTotal(target, streamRequest.headers)
    if (total === null) {
      await res.body?.cancel().catch(() => {})
      return finalize(jsonError(502, 'Unknown media size'), 'no-store')
    }
    const ranged = rangedResponse(res, rangeSpec, total, contentType)
    if (!ranged) {
      await res.body?.cancel().catch(() => {})
      return finalize(jsonError(416, 'Range not satisfiable'), 'no-store')
    }
    return finalizeMedia(ranged)
  }

  const file = sendFile(res, contentType)
  if (file.status !== 200 && file.status !== 206) return finalize(file, 'no-store')
  const cacheControl = file.headers.get('Cache-Control') ?? 'public, max-age=600'
  const response = finalizeMedia(file, cacheControl)
  putMediaCache(cache, cacheKey, response)
  return response
}
