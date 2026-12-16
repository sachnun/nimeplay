import * as workers from 'cloudflare:workers'
import { getRequestExecutionContext } from 'vinext/shims/request-context'
import { openStreamRequest, rewriteHlsPlaylist, proxiedStreamUrl } from '@/modules/media/stream'
import { streamMega } from '@/modules/media/mega'
import { needsUpstreamReferer, upstreamHeadersFor } from '@/modules/extractors/hosts'
import { jsonError } from '@/server/http/responses'

const UPSTREAM_TIMEOUT_MS = 10_000
const STRIPPED_ON_RETRY = ['User-Agent', 'Referer', 'Origin', 'Accept', 'Accept-Language']
const MEDIA_WINDOW_BYTES = 8 * 1024 * 1024
const MEGA_WINDOW_BYTES = 1024 * 1024
const MEDIA_CACHE_MAX_BYTES = MEDIA_WINDOW_BYTES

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
  const limiter = (workers.env as unknown as { STREAM_RATE_LIMIT?: RateLimiter }).STREAM_RATE_LIMIT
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
  return new Request(`https://media-cache-v2.nimeplay.internal/${digest}`, { method: 'GET' })
}

function storeMedia(cache: Cache | null, key: Request | null, response: Response): void {
  if (!cache || !key) return
  if (response.status !== 200) return
  const length = Number(response.headers.get('content-length'))
  if (!Number.isFinite(length) || length <= 0 || length > MEDIA_CACHE_MAX_BYTES) return
  getRequestExecutionContext()?.waitUntil(cache.put(key, response.clone()).catch(() => {}))
}

export function normalizeRange(range: string | undefined, windowBytes: number = MEDIA_WINDOW_BYTES): string | undefined {
  if (!range) return undefined
  const parsed = parseRange(range)
  if (!parsed) return range
  const maxEnd = parsed.start + windowBytes - 1
  const end = parsed.end === null ? maxEnd : Math.min(parsed.end, maxEnd)
  return `bytes=${parsed.start}-${end}`
}

interface ByteRange {
  start: number
  end: number | null
}

function parseRange(value: string | undefined): ByteRange | null {
  if (!value) return null
  const match = /^bytes=(\d+)-(\d*)$/i.exec(value.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : null
  if (!Number.isFinite(start) || start < 0) return null
  if (end !== null && (!Number.isFinite(end) || end < start)) return null
  return { start, end }
}

async function upstreamTotal(target: URL, headers: Record<string, string>): Promise<number | null> {
  const head = await fetch(target, {
    method: 'HEAD',
    headers: buildHeaders(target, undefined, headers),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  }).catch(() => null)
  if (head) {
    const length = Number(head.headers.get('content-length'))
    await head.body?.cancel().catch(() => {})
    if (Number.isFinite(length) && length > 0) return length
  }
  const probe = await fetchUpstream(target, buildHeaders(target, 'bytes=1-1', headers))
  if (!probe) return null
  const total = Number(probe.headers.get('content-range')?.match(/bytes\s+\d+-\d+\/(\d+)/)?.[1])
  const length = Number(probe.headers.get('content-length'))
  const status = probe.status
  await probe.body?.cancel().catch(() => {})
  if (Number.isFinite(total) && total > 0) return total
  if (status === 200 && Number.isFinite(length) && length > 0) return length
  return null
}

function sliceBody(body: ReadableStream<Uint8Array> | null, start: number, count: number): ReadableStream<Uint8Array> | null {
  if (!body) return null
  const reader = body.getReader()
  let skipped = 0
  let sent = 0
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) {
          controller.close()
          return
        }
        let value = chunk.value
        if (skipped < start) {
          const skip = start - skipped
          if (value.byteLength <= skip) {
            skipped += value.byteLength
            continue
          }
          value = value.subarray(skip)
          skipped = start
        }
        const remaining = count - sent
        if (value.byteLength >= remaining) {
          controller.enqueue(value.subarray(0, remaining))
          await reader.cancel().catch(() => {})
          controller.close()
          return
        }
        sent += value.byteLength
        controller.enqueue(value)
        return
      }
    },
    cancel: reason => {
      void reader.cancel(reason).catch(() => {})
    },
  })
}

const RANGEABLE_FILE = /\.(mp4|m4v|webm|mkv|mov)$/i
const CONTENT_RANGE = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i

function limitPartial(res: Response, windowBytes: number, contentType: string | null): Response | null {
  const match = CONTENT_RANGE.exec(res.headers.get('content-range')?.trim() ?? '')
  if (!match) return null
  const start = Number(match[1])
  const end = Number(match[2])
  const span = end - start + 1
  const length = Number(res.headers.get('content-length'))
  const actual = Number.isFinite(length) && length > 0 ? Math.min(length, span) : span
  if (actual <= windowBytes) return null
  const body = sliceBody(res.body, 0, windowBytes)
  if (!body) return null
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${start + windowBytes - 1}/${match[3]}`,
      'Content-Length': String(windowBytes),
      'Accept-Ranges': 'bytes',
    },
  })
}

function rangedResponse(res: Response, range: ByteRange, total: number, contentType: string | null): Response | null {
  const end = Math.min(range.end ?? total - 1, total - 1)
  if (range.start >= total || end < range.start) return null
  const body = sliceBody(res.body, range.start, end - range.start + 1)
  if (!body) return null
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'Content-Range': `bytes ${range.start}-${end}/${total}`,
      'Content-Length': String(end - range.start + 1),
      'Accept-Ranges': 'bytes',
    },
  })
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

async function respondMega(megaKey: string, target: URL, range: string | undefined): Promise<Response> {
  const mega = await streamMega(target.toString(), megaKey, range).catch(error => {
    console.error('mega stream failed', {
      host: target.hostname,
      message: error instanceof Error ? error.message : String(error),
    })
    return null
  })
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
  const contentRange = res.headers.get('content-range')
  if (contentRange) headers['Content-Range'] = contentRange
  if (!res.body) return jsonError(502, 'Empty upstream response')
  if (Number.isFinite(contentLength) && contentLength > 0) {
    headers['Content-Length'] = String(contentLength)
    if (res.status === 200 && contentLength > MEDIA_CACHE_MAX_BYTES) headers['Cache-Control'] = 'no-store'
  }
  return new Response(res.body, { status: res.status, headers })
}

async function sendPlaylist(res: Response, target: URL, contentType: string | null): Promise<Response> {
  const body = await res.text()
  const rewritten = await rewriteHlsPlaylist(body, target.toString(), proxiedStreamUrl).catch(() => body)
  return new Response(rewritten, {
    headers: { 'Content-Type': contentType || 'application/vnd.apple.mpegurl' },
  })
}

function finalizeMedia(response: Response, cacheControl = 'public, max-age=600'): Response {
  const headers = response.headers
  if (response.status !== 206) headers.delete('Content-Range')
  const length = headers.get('Content-Length')
  if (length === null || !(Number(length) > 0)) headers.delete('Content-Length')
  headers.set('Cache-Control', cacheControl)
  headers.set('Access-Control-Allow-Origin', '*')
  return response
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

  const customHeaders = Object.keys(streamRequest.headers).length > 0
  const directFile =
    !streamRequest.megaKey &&
    !customHeaders &&
    !isPlaylistUrl(target) &&
    RANGEABLE_FILE.test(target.pathname) &&
    !needsUpstreamReferer(target.toString())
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
    (RANGEABLE_FILE.test(target.pathname) ? `bytes=0-${windowBytes - 1}` : undefined)
  const cache = isPlaylistUrl(target) || range ? null : mediaCache()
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
    console.error('stream upstream failed', { host: target.hostname, status: res?.status ?? null })
    await res?.body?.cancel().catch(() => {})
    return finalize(jsonError(502, 'Failed to fetch stream'), 'no-store', true)
  }

  const contentType = mediaContentType(res.headers.get('content-type'), target)
  if (isPlaylistUrl(target) || isPlaylistResponse(contentType)) {
    return finalize(await sendPlaylist(res, target, contentType), 'public, max-age=15', true)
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
      return finalize(jsonError(502, 'Unknown media size'), 'no-store', true)
    }
    const ranged = rangedResponse(res, rangeSpec, total, contentType)
    if (!ranged) {
      await res.body?.cancel().catch(() => {})
      return finalize(jsonError(416, 'Range not satisfiable'), 'no-store', true)
    }
    return finalizeMedia(ranged)
  }

  const file = sendFile(res, contentType)
  if (file.status !== 200 && file.status !== 206) return finalize(file, 'no-store', true)
  const cacheControl = file.headers.get('Cache-Control') ?? 'public, max-age=600'
  const response = finalizeMedia(file, cacheControl)
  storeMedia(cache, cacheKey, response)
  return response
}
