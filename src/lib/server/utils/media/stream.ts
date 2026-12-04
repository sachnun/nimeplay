import { SHORT_LINK_TTL_MS, isShortLinkId, recallStreamLink, rememberStreamLink } from './stream-links'

const STREAM_PATH = '/api/stream'
const FILE_NAME_MAX = 48
const SAFE_FILE_NAME = /^[a-z0-9][a-z0-9._-]*$/i
const FILE_EXTENSIONS = new Set([
  'm3u8',
  'ts',
  'mp4',
  'm4v',
  'mkv',
  'webm',
  'mov',
  'm4s',
  'aac',
  'vtt',
  'key',
])

export async function openStreamRequest(
  value: string,
): Promise<{ url: string; headers: Record<string, string>; megaKey?: string } | null> {
  if (!isShortLinkId(value)) return null
  const link = await recallStreamLink(value)
  if (!link) return null
  return { url: link.url, headers: link.headers ?? {}, megaKey: link.megaKey }
}

function pathnameOf(rawUrl: string): string {
  try {
    return new URL(rawUrl, 'https://placeholder.invalid').pathname
  } catch {
    return ''
  }
}

export function streamFileExtension(rawUrl: string, fallback = 'ts'): string {
  const ext = pathnameOf(rawUrl).toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  return FILE_EXTENSIONS.has(ext) ? ext : fallback
}

export function streamFileName(rawUrl: string, fallback = 'segment', extension?: string): string {
  const ext = extension ?? streamFileExtension(rawUrl)
  const base = pathnameOf(rawUrl).split('/').pop()?.replace(/\.[a-z0-9]+$/i, '') ?? ''
  const safe = base.length > 0 && base.length <= FILE_NAME_MAX && SAFE_FILE_NAME.test(base) ? base : fallback
  return `${safe}.${ext}`
}

export function proxiedStreamPath(token: string, fileName?: string): string {
  return `${STREAM_PATH}/${token}${fileName ? `/${fileName}` : ''}`
}

export function tokenFromStreamPath(segments: string[] | undefined): string {
  const head = segments?.[0] ?? ''
  return head.replace(/\.[a-z0-9]+$/i, '')
}

export async function streamPlayPath(
  url: string,
  headers?: Record<string, string>,
  megaKey?: string,
  ttlMs: number = SHORT_LINK_TTL_MS,
): Promise<string> {
  const id = await rememberStreamLink(url, headers, megaKey, ttlMs)
  return proxiedStreamPath(id, streamFileName(url))
}

export async function proxiedStreamUrl(rawUrl: string, baseUrl?: string): Promise<string> {
  return streamPlayPath(new URL(rawUrl, baseUrl).toString(), undefined, undefined, SHORT_LINK_TTL_MS)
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
