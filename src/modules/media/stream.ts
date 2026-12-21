import { STREAM_FILE_EXTENSIONS } from '@/shared/utils/media'
import { gphotoSignedUrlTtlMs, gphotoVideoUrl, isGphotoPlaybackUrl } from '@/modules/gphoto/hls'
import { createStreamToken, isStreamToken, readStreamToken, STREAM_TOKEN_TTL_MS } from '@/modules/media/stream-token'

const STREAM_PATH = '/media/stream'

export async function openStreamRequest(value: string): Promise<{
  url: string
  headers: Record<string, string>
  megaKey?: string
  gphoto?: boolean
} | null> {
  if (!isStreamToken(value)) return null
  const link = await readStreamToken(value)
  if (!link) return null
  return {
    url: link.url,
    headers: link.headers ?? {},
    ...(link.megaKey ? { megaKey: link.megaKey } : {}),
    ...(link.gphoto ? { gphoto: true } : {}),
  }
}

function pathnameOf(rawUrl: string): string {
  try {
    return new URL(rawUrl, 'https://placeholder.invalid').pathname
  } catch {
    return ''
  }
}

function streamFileExtension(rawUrl: string, fallback = 'ts'): string {
  const ext = pathnameOf(rawUrl).toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  return STREAM_FILE_EXTENSIONS.has(ext) ? ext : fallback
}

function proxiedStreamPath(token: string, extension?: string): string {
  return `${STREAM_PATH}/${token}${extension ? `.${extension}` : ''}`
}

export function tokenFromStreamPath(segments: string[] | undefined): string {
  const head = segments?.[0] ?? ''
  return head.replace(/\.[a-z0-9]+$/i, '')
}

export async function streamPlayPath(
  url: string,
  headers?: Record<string, string>,
  megaKey?: string,
  ttlMs: number = STREAM_TOKEN_TTL_MS,
): Promise<string> {
  const id = await createStreamToken(url, headers, megaKey, ttlMs)
  return proxiedStreamPath(id, streamFileExtension(url))
}

export async function gphotoPlayPath(
  mediaKey: string,
  contentVersion?: number | null,
  height?: number | null,
  ttlMs: number = STREAM_TOKEN_TTL_MS,
): Promise<string> {
  const url = gphotoVideoUrl(mediaKey, contentVersion, height)
  const id = await createStreamToken(url, undefined, undefined, ttlMs, true)
  return proxiedStreamPath(id, 'mp4')
}

export async function sealGphotoUrl(rawUrl: string, baseUrl?: string): Promise<string> {
  const url = new URL(rawUrl, baseUrl).toString()
  if (!isGphotoPlaybackUrl(url)) throw new Error('gphoto stream host is not allowed')
  const ttlMs = gphotoSignedUrlTtlMs(url)
  const id = await createStreamToken(url, undefined, undefined, ttlMs, true)
  return proxiedStreamPath(id, streamFileExtension(url))
}

export async function proxiedStreamUrl(rawUrl: string, baseUrl?: string): Promise<string> {
  return streamPlayPath(new URL(rawUrl, baseUrl).toString(), undefined, undefined, STREAM_TOKEN_TTL_MS)
}

export async function rewriteHlsPlaylist(
  text: string,
  baseUrl: string,
  seal: (rawUrl: string, baseUrl?: string) => Promise<string> = proxiedStreamUrl,
): Promise<string> {
  const lines = text.split('\n').map(async line => {
    const trimmed = line.trim()
    if (!trimmed) return line
    if (trimmed.startsWith('#')) {
      const uris = [...line.matchAll(/URI="([^"]+)"/g)].map(match => match[1] ?? '')
      if (uris.length === 0) return line
      const sealed = await Promise.all(uris.map(uri => seal(uri, baseUrl)))
      let index = 0
      return line.replace(/URI="([^"]+)"/g, () => `URI="${sealed[index++] ?? ''}"`)
    }
    return seal(trimmed, baseUrl)
  })
  return (await Promise.all(lines)).join('\n')
}
