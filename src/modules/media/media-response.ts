import { rewriteHlsPlaylist, proxiedStreamUrl } from '@/modules/media/stream'
import { streamMega } from '@/modules/media/mega'
import { jsonError } from '@/server/http/responses'
import { MEDIA_CACHE_MAX_BYTES } from '@/server/config'
import { MEDIA_TYPES } from '@/shared/utils/media'

export function mediaContentType(upstreamType: string | null, target: URL): string | null {
  if (upstreamType && !/octet-stream/i.test(upstreamType)) return upstreamType
  const ext = target.pathname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]
  return (ext && MEDIA_TYPES[ext]) || upstreamType
}

export function isPlaylistUrl(url: URL): boolean {
  return url.pathname.toLowerCase().endsWith('.m3u8')
}

export function isPlaylistResponse(contentType: string | null): boolean {
  return Boolean(contentType && contentType.toLowerCase().includes('mpegurl'))
}

export async function respondMega(megaKey: string, target: URL, range: string | undefined): Promise<Response> {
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

export function sendFile(res: Response, contentType: string | null): Response {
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

export async function sendPlaylist(res: Response, target: URL, contentType: string | null): Promise<Response> {
  const body = await res.text()
  const rewritten = await rewriteHlsPlaylist(body, target.toString(), proxiedStreamUrl).catch(() => body)
  return new Response(rewritten, {
    headers: { 'Content-Type': contentType || 'application/vnd.apple.mpegurl' },
  })
}

export function finalizeMedia(response: Response, cacheControl = 'public, max-age=600'): Response {
  const headers = response.headers
  if (response.status !== 206) headers.delete('Content-Range')
  const length = headers.get('Content-Length')
  if (length === null || !(Number(length) > 0)) headers.delete('Content-Length')
  headers.set('Cache-Control', cacheControl)
  return response
}

export function finalize(response: Response, cacheControl: string): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', cacheControl)
  return new Response(response.body, { status: response.status, headers })
}
