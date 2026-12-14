import { env } from 'cloudflare:workers'
import { getRequestExecutionContext } from 'vinext/shims/request-context'
import { openStreamRequest, rewriteHlsPlaylist, proxiedStreamUrl } from '@/modules/media/stream'
import { streamMega } from '@/modules/media/mega'
import { upstreamHeadersFor } from '@/modules/extractors/hosts'
import { jsonError } from '@/server/http/responses'

const UPSTREAM_TIMEOUT_MS = 10_000
const STRIPPED_ON_RETRY = ['User-Agent', 'Referer', 'Origin', 'Accept', 'Accept-Language']
const MEDIA_CACHE_MAX_BYTES = 8 * 1024 * 1024

const MEDIA_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
}

interface RateLimiter {
  limit(input: { key: string }): Promise<{ success: boolean }>
}

async function isRateLimited(request: Request): Promise<boolean> {
  const limiter = (env as unknown as { STREAM_RATE_LIMIT?: RateLimiter }).STREAM_RATE_LIMIT
  if (!limiter) return false
  const key = request.headers.get('cf-connecting-ip') ?? 'anonymous'
  const { success } = await limiter.limit({ key }).catch(() => ({ success: true }))
  return !success
}

function fetchUpstream(target: URL, headers: Record<string, string>): Promise<Response | null> {
  return fetch(target, { headers, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) }).catch(() => null)
}

function mediaContentType(upstreamType: string | null, target: URL): string | null {
  if (upstreamType && !/octet-stream/i.test(upstreamType)) return upstreamType
  const ext = target.pathname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]
  return (ext && MEDIA_TYPES[ext]) || upstreamType
}

function isPlaylistUrl(url: URL): boolean {
  return url.pathname.toLowerCase().endsWith('.m3u8')
}

function isPlaylistResponse(contentType: string | null): boolean {
  return Boolean(contentType && contentType.toLowerCase().includes('mpegurl'))
}

function mediaCache(): Cache | null {
  if (typeof caches === 'undefined') return null
  return (caches as unknown as { default?: Cache }).default ?? null
}

function mediaCacheKey(target: URL, range: string | undefined, megaKey: string | undefined): Request {
  const input = `${target.toString()}\n${range ?? ''}\n${megaKey ?? ''}`
  let first = 0x811c9dc5
  let second = 0x01000193
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index)
    first = Math.imul(first ^ code, 16777619)
    second = Math.imul(second + code, 2246822519)
  }
  const digest = `${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`
  return new Request(`https://media-cache.nimeplay.internal/${digest}`, { method: 'GET' })
}

function storeMedia(cache: Cache | null, key: Request | null, response: Response): void {
  if (!cache || !key) return
  if (response.status !== 200 && response.status !== 206) return
  const length = Number(response.headers.get('content-length'))
  if (!Number.isFinite(length) || length <= 0 || length > MEDIA_CACHE_MAX_BYTES) return
  getRequestExecutionContext()?.waitUntil(cache.put(key, response.clone()).catch(() => {}))
}

function parseTarget(raw: string): URL | null {
  try {
    const target = new URL(raw)
    return ['http:', 'https:'].includes(target.protocol) ? target : null
  } catch {
    return null
  }
}

function buildHeaders(target: URL, range: string | undefined, extra: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...upstreamHeadersFor(target.toString(), range), ...extra }
  for (const [key, value] of Object.entries(headers)) if (value === '') delete headers[key]
  return headers
}

async function fetchWithRetry(target: URL, headers: Record<string, string>): Promise<Response | null> {
  const res = await fetchUpstream(target, headers)
  if (!res || res.ok || res.status === 206) return res
  await res.body?.cancel().catch(() => {})
  const minimal = { ...headers }
  for (const key of STRIPPED_ON_RETRY) delete minimal[key]
  return fetchUpstream(target, minimal)
}

const MEDIA_HEADERS = ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges'] as const

function mediaHeaders(source: Headers, status: number): Headers {
  const headers = new Headers()
  for (const name of MEDIA_HEADERS) {
    const value = source.get(name)
    if (value !== null) headers.set(name, value)
  }
  if (status !== 206) headers.delete('Content-Range')
  const length = headers.get('Content-Length')
  if (length === null || !(Number(length) > 0)) headers.delete('Content-Length')
  return headers
}

function mediaResponse(body: BodyInit | null, status: number, source: Headers, cacheControl: string): Response {
  const headers = mediaHeaders(source, status)
  headers.set('Cache-Control', cacheControl)
  headers.set('Access-Control-Allow-Origin', '*')
  return new Response(body, { status, headers })
}

async function respondMega(megaKey: string, target: URL, range: string | undefined): Promise<Response> {
  const mega = await streamMega(target.toString(), megaKey, range).catch(() => null)
  if (!mega) return jsonError(502, 'Failed to fetch stream')
  const headers: Record<string, string> = {
    'Content-Type': mega.contentType,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(mega.end - mega.start + 1),
  }
  if (mega.status === 206) headers['Content-Range'] = `bytes ${mega.start}-${mega.end}/${mega.total}`
  return new Response(mega.body, { status: mega.status, headers })
}

function sendFile(res: Response, contentType: string | null): Response {
  const headers: Record<string, string> = {
    'Content-Type': contentType || 'application/octet-stream',
    'Accept-Ranges': res.headers.get('accept-ranges') === 'none' ? 'none' : 'bytes',
  }
  const contentLength = Number(res.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > 0) headers['Content-Length'] = String(contentLength)
  const contentRange = res.headers.get('content-range')
  if (contentRange) headers['Content-Range'] = contentRange
  if (!res.body) return jsonError(502, 'Empty upstream response')
  return new Response(res.body, { status: res.status, headers })
}

async function sendPlaylist(res: Response, target: URL, contentType: string | null): Promise<Response> {
  const body = await res.text()
  const rewritten = await rewriteHlsPlaylist(body, target.toString(), proxiedStreamUrl).catch(() => body)
  return new Response(rewritten, {
    headers: { 'Content-Type': contentType || 'application/vnd.apple.mpegurl' },
  })
}

function finalizeMedia(response: Response): Response {
  return mediaResponse(response.body, response.status, response.headers, 'public, max-age=600')
}

function finalize(response: Response, cacheControl: string, cors: boolean): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', cacheControl)
  if (cors) headers.set('Access-Control-Allow-Origin', '*')
  return new Response(response.body, { status: response.status, headers })
}

export async function streamResponse(request: Request, token: string): Promise<Response> {
  if (!token) return finalize(jsonError(400, 'Missing stream token'), 'no-store', true)
  if (await isRateLimited(request)) {
    const limited = jsonError(429, 'Too many requests')
    limited.headers.set('retry-after', '60')
    return finalize(limited, 'no-store', true)
  }

  const streamRequest = await openStreamRequest(token)
  if (!streamRequest) return finalize(jsonError(403, 'Invalid or expired stream token'), 'no-store', true)

  const target = parseTarget(streamRequest.url)
  if (!target) return finalize(jsonError(400, 'Invalid stream URL'), 'no-store', true)

  const range = request.headers.get('range') || undefined
  const customHeaders = Object.keys(streamRequest.headers).length > 0
  if (!streamRequest.megaKey && !customHeaders && !isPlaylistUrl(target)) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.toString(),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    })
  }

  const cache = isPlaylistUrl(target) ? null : mediaCache()
  const cacheKey = cache ? mediaCacheKey(target, range, streamRequest.megaKey) : null
  const cached = cacheKey ? await cache?.match(cacheKey) : undefined
  if (cached) return cached

  if (streamRequest.megaKey) {
    const upstream = await respondMega(streamRequest.megaKey, target, range)
    if (upstream.status !== 200 && upstream.status !== 206) return finalize(upstream, 'no-store', true)
    const mega = finalizeMedia(upstream)
    storeMedia(cache, cacheKey, mega)
    return mega
  }

  const res = await fetchWithRetry(target, buildHeaders(target, range, streamRequest.headers))
  if (!res || (!res.ok && res.status !== 206)) {
    await res?.body?.cancel().catch(() => {})
    return finalize(
      new Response(null, { status: 302, headers: { Location: target.toString(), 'Referrer-Policy': 'no-referrer' } }),
      'no-store',
      false,
    )
  }

  const contentType = mediaContentType(res.headers.get('content-type'), target)
  if (isPlaylistUrl(target) || isPlaylistResponse(contentType)) {
    return finalize(await sendPlaylist(res, target, contentType), 'public, max-age=15', true)
  }
  const file = sendFile(res, contentType)
  if (file.status !== 200 && file.status !== 206) return finalize(file, 'no-store', true)
  const response = finalizeMedia(file)
  storeMedia(cache, cacheKey, response)
  return response
}
