import { env } from 'cloudflare:workers'
import { GphotoStreamError, streamGphotoFile } from '@/modules/gphoto/file-stream'
import { isGphotoPlaybackUrl, needsGphotoBearer } from '@/modules/gphoto/hls'
import { getGphotoAccessToken, refreshGphotoAccessToken } from '@/modules/gphoto/auth'
import { finalize, isPlaylistResponse, isPlaylistUrl, mediaContentType } from '@/modules/media/media-response'
import { rewriteHlsPlaylist, sealGphotoUrl } from '@/modules/media/stream'
import { jsonError } from '@/server/http/responses'

interface GphotoStreamLink {
  url: string
  gphoto?: boolean
}

function authData(): string {
  const data = (env as { GPHOTO_AUTH_DATA?: string }).GPHOTO_AUTH_DATA ?? process.env.GPHOTO_AUTH_DATA ?? ''
  if (!data) throw new Error('GPHOTO_AUTH_DATA is not set')
  return data
}

function gphotoHeaders(url: URL, bearer: string | null, request: Request): Record<string, string> {
  const headers: Record<string, string> = { Accept: '*/*' }
  const range = request.headers.get('range')
  if (range) headers.Range = range
  if (bearer && needsGphotoBearer(url.toString())) headers.Authorization = `Bearer ${bearer}`
  return headers
}

async function fetchGphoto(url: URL, headers: Record<string, string>): Promise<Response> {
  return fetch(url, {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(120_000),
  })
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

const GPHOTO_HLS_PATH = /(?:^|[=,;])hls(?:[-=,;]|$)/i

function gphotoPlaylistContentType(target: URL, contentType: string | null): string | null {
  if (contentType && !/octet-stream/i.test(contentType)) return contentType
  if (GPHOTO_HLS_PATH.test(target.pathname)) return 'application/vnd.apple.mpegurl'
  return null
}

function isGphotoPlaylist(target: URL, contentType: string | null): boolean {
  return isPlaylistUrl(target) || isPlaylistResponse(contentType) || GPHOTO_HLS_PATH.test(target.pathname)
}

async function upstream(url: URL, request: Request): Promise<Response | null> {
  const auth = authData()
  let token: string | null = null
  if (needsGphotoBearer(url.toString())) {
    token = (await getGphotoAccessToken(auth)).value
  }
  let response = await fetchGphoto(url, gphotoHeaders(url, token, request))
  if (response.status === 401 && token) {
    await response.body?.cancel().catch(() => {})
    token = (await refreshGphotoAccessToken(auth)).value
    response = await fetchGphoto(url, gphotoHeaders(url, token, request))
  }
  return response
}

function isGphotoFileRequest(request: Request, target: URL): boolean {
  if (GPHOTO_HLS_PATH.test(target.pathname)) return false
  try {
    return new URL(request.url).pathname.toLowerCase().endsWith('.mp4')
  } catch {
    return false
  }
}

export async function streamGphotoResponse(request: Request, link: GphotoStreamLink): Promise<Response> {
  if (!isGphotoPlaybackUrl(link.url)) return finalize(jsonError(400, 'Invalid gphoto stream URL'), 'no-store')
  const target = new URL(link.url)
  if (isGphotoFileRequest(request, target)) {
    try {
      return await streamGphotoFile(request, link.url)
    } catch (error) {
      if (error instanceof GphotoStreamError) return finalize(jsonError(error.status, error.message), 'no-store')
      console.error('gphoto file stream failed', {
        host: target.hostname,
        message: error instanceof Error ? error.message : String(error),
      })
      return finalize(jsonError(502, 'Failed to fetch gphoto stream'), 'no-store')
    }
  }
  const response = await upstream(target, request).catch(() => null)
  if (!response) return finalize(jsonError(502, 'Failed to fetch gphoto stream'), 'no-store')
  if (isRedirect(response.status)) {
    const location = response.headers.get('location')
    await response.body?.cancel().catch(() => {})
    if (!location) return finalize(jsonError(502, 'Failed to fetch gphoto stream'), 'no-store')
    const redirect = new URL(location, target).toString()
    if (!isGphotoPlaybackUrl(redirect)) return finalize(jsonError(502, 'Invalid gphoto redirect'), 'no-store')
    const headers = new Headers({ Location: redirect, 'Referrer-Policy': 'no-referrer' })
    return finalize(new Response(null, { status: 302, headers }), 'no-store')
  }
  if (!response.ok && response.status !== 206) {
    const status = response.status
    await response.body?.cancel().catch(() => {})
    if (status === 403 || status === 410) return finalize(jsonError(403, 'gphoto stream expired'), 'no-store')
    return finalize(jsonError(502, 'Failed to fetch gphoto stream'), 'no-store')
  }
  const contentType = gphotoPlaylistContentType(target, mediaContentType(response.headers.get('content-type'), target))
  if (isGphotoPlaylist(target, contentType)) {
    const text = await response.text()
    try {
      const base = response.url || target.toString()
      const rewritten = await rewriteHlsPlaylist(text, base, sealGphotoUrl)
      const playlist = new Response(rewritten, {
        headers: { 'Content-Type': contentType || 'application/vnd.apple.mpegurl' },
      })
      return finalize(playlist, 'no-store')
    } catch {
      return finalize(jsonError(502, 'Failed to rewrite gphoto playlist'), 'no-store')
    }
  }
  const headers: Record<string, string> = {
    'Content-Type': contentType || 'video/mp2t',
    'Cache-Control': 'no-store',
  }
  const length = response.headers.get('content-length')
  if (length) headers['Content-Length'] = length
  if (response.headers.get('accept-ranges')) headers['Accept-Ranges'] = response.headers.get('accept-ranges') ?? 'bytes'
  if (response.status === 206) {
    const range = response.headers.get('content-range')
    if (range) headers['Content-Range'] = range
  }
  return finalize(new Response(response.body, { status: response.status, headers }), 'no-store')
}
