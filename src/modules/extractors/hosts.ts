import { getSpoofHeaders } from '@/server/net/spoof'

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
  quot: '"',
}

function decodeHtmlEntities(value: string): string {
  if (!value.includes('&')) return value
  return value.replace(/&(#[0-9]+|#x[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const code =
        entity[1]?.toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10)
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return HTML_ENTITIES[entity] ?? match
  })
}

export function asHttpUrl(value: string | null | undefined, base?: string): string | null {
  if (!value) return null
  const trimmed = decodeHtmlEntities(value).trim()
  if (!trimmed) return null
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return null
  try {
    const resolved = base ? new URL(trimmed, base).toString() : trimmed
    const parsed = new URL(resolved)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

const PLACEHOLDER_PATTERNS = [
  'novideo',
  'bigbuckbunny',
  'big_buck_bunny',
  'mov_bbb',
  'bbb.mp4',
  'test-videos',
  'sample-videos',
  'samplelib.com',
  'gtv-videos-bucket/sample',
  'w3schools.com/html/mov_',
  'w3schools.com/html/movie.mp4',
  'blank.mp4',
  'empty.mp4',
  'deleted.mp4',
  'missing.mp4',
  'notfound.mp4',
  '404.mp4',
]

export function isPlaceholderStreamUrl(value: string | null | undefined): boolean {
  if (!value) return false
  const lower = value.toLowerCase()
  return PLACEHOLDER_PATTERNS.some(pattern => lower.includes(pattern))
}

const HD_PATTERNS = [
  'desustream.',
  '/ondesu/new/hd/',
  '/desudesu/new/hd/',
  '/otakustream/new/',
  '/moedesu/new/hd/',
  '/otakuwatch',
  '/dstream/arcg',
]

export function isDesuStreamHd(url: string): boolean {
  return HD_PATTERNS.some(p => url.includes(p))
}

export async function extractDesuStream(embedUrl: string, html: string): Promise<string | null> {
  const lazyUrl = html.match(/videoURL\s*=\s*"([^"]+)"/)?.[1] ?? html.match(/videoURL\s*=\s*'([^']+)'/)?.[1]
  const resolvedLazy = asHttpUrl(lazyUrl, embedUrl)
  if (resolvedLazy && !isPlaceholderStreamUrl(resolvedLazy)) return resolvedLazy
  const sourceMatch = html.match(/<source\s+[^>]*src="([^"]+)"/)?.[1]
  const resolvedSource = asHttpUrl(sourceMatch, embedUrl)
  if (resolvedSource && !isPlaceholderStreamUrl(resolvedSource)) return resolvedSource
  const sourceSingle = html.match(/<source\s+[^>]*src='([^']+)'/)?.[1]
  const resolvedSingle = asHttpUrl(sourceSingle, embedUrl)
  if (resolvedSingle && !isPlaceholderStreamUrl(resolvedSingle)) return resolvedSingle
  const playerjsDouble = html.match(/file:\s*"(https?:\/\/[^"]+)"/)?.[1]
  const resolvedDouble = asHttpUrl(playerjsDouble)
  if (resolvedDouble && !isPlaceholderStreamUrl(resolvedDouble)) return resolvedDouble
  const playerjsSingle = html.match(/file:\s*'([^']+)'/)?.[1]
  const resolvedSingle2 = asHttpUrl(playerjsSingle)
  if (resolvedSingle2 && !isPlaceholderStreamUrl(resolvedSingle2)) return resolvedSingle2
  return null
}

export function isDesuDrive(url: string): boolean {
  return url.includes('/desudrive/')
}

export async function extractDesuDrive(_embedUrl: string, html: string): Promise<string | null> {
  const match = html.match(/otakudesu\('(\{[^']+\})'\)/)
  if (!match) return null
  try {
    const raw = match[1]
    if (!raw) return null
    const data = JSON.parse(raw)
    const resolved = asHttpUrl(data.file)
    if (resolved && isPlaceholderStreamUrl(resolved)) return null
    return resolved
  } catch {
    return null
  }
}

export function isFiledon(url: string): boolean {
  return url.toLowerCase().includes('filedon')
}

export async function extractFiledon(_embedUrl: string, html: string): Promise<string | null> {
  const match = html.match(/data-page="([^"]+)"/)
  if (!match) return null
  try {
    const raw = match[1]
    if (!raw) return null
    const decoded = raw
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#039;/g, "'")
    const page = JSON.parse(decoded)
    const url = page?.props?.url
    if (typeof url !== 'string' || !url.includes('r2.cloudflarestorage.com')) return null
    return asHttpUrl(url)
  } catch {
    return null
  }
}

export function isMoeplay(url: string): boolean {
  return url.includes('/moeplay/') || url.includes('desustream.me')
}

function parseMoeplayHtml(html: string, base?: string): string | null {
  const candidates = [
    html.match(/<source\s+[^>]*src="([^"]+)"/)?.[1],
    html.match(/<source\s+[^>]*src='([^']+)'/)?.[1],
    html.match(/file:\s*"(https?:\/\/[^"]+)"/)?.[1],
    html.match(/file:\s*'([^']+)'/)?.[1],
    html.match(/https?:\/\/[^\s"'<>]*googlevideo[^\s"'<>]*/)?.[0],
  ]
  for (const candidate of candidates) {
    const resolved = asHttpUrl(candidate, base)
    if (resolved && !isPlaceholderStreamUrl(resolved)) return resolved
  }
  return null
}

export async function extractMoeplay(embedUrl: string, html: string): Promise<string | null> {
  return parseMoeplayHtml(html, embedUrl)
}

function parseYouruploadHtml(html: string, base?: string): string | null {
  const candidates = [
    html.match(/og:video[^>]+content="([^"]+)"/)?.[1],
    html.match(/file:\s*'([^']+)'/)?.[1],
    html.match(/file:\s*"(https?:\/\/[^"]+)"/)?.[1],
    html.match(/<source\s+[^>]*src="([^"]+)"/)?.[1],
    html.match(/https?:\/\/[^\s"'<>]+\.mp4[^\s"'<>]*/)?.[0],
  ]
  for (const candidate of candidates) {
    const resolved = asHttpUrl(candidate, base)
    if (resolved && !isPlaceholderStreamUrl(resolved)) return resolved
  }
  return null
}

export function isYourupload(url: string): boolean {
  const lower = url.toLowerCase()
  return lower.includes('yourupload.com') || url.includes('vidcache.net')
}

export async function extractYourupload(embedUrl: string, html: string): Promise<string | null> {
  return parseYouruploadHtml(html, embedUrl)
}

export function isYuplod(url: string): boolean {
  return url.includes('yuplod')
}

async function fetchNestedHtml(url: string, referer: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: embedPageHeadersFor(referer),
      signal: AbortSignal.timeout(8000),
    })
    return await res.text()
  } catch {
    return ''
  }
}

function resolveNestedSrc(src: string, base: string): string | null {
  return asHttpUrl(src, base)
}

export async function extractYuplod(embedUrl: string, html: string): Promise<string | null> {
  const nestedMatch = html.match(/<iframe[^>]+src=(?:"([^"]+)"|'([^']+)')/)
  const nestedSrc = nestedMatch?.[1] ?? nestedMatch?.[2]
  if (!nestedSrc) return parseYouruploadHtml(html, embedUrl)
  const nestedUrl = resolveNestedSrc(nestedSrc, embedUrl)
  if (!nestedUrl) return parseYouruploadHtml(html, embedUrl)
  const nestedHtml = await fetchNestedHtml(nestedUrl, embedUrl)
  if (!nestedHtml) return null
  return parseYouruploadHtml(nestedHtml, nestedUrl)
}

export function isAnimeverse(url: string): boolean {
  return url.toLowerCase().includes('animeverse')
}

export async function extractAnimeverse(embedUrl: string, html: string): Promise<string | null> {
  return parseMoeplayHtml(html, embedUrl) ?? parseYouruploadHtml(html, embedUrl)
}

export function isPixeldrain(url: string): boolean {
  return url.toLowerCase().includes('pixeldrain')
}

function pixeldrainDirectUrl(embedUrl: string): string | null {
  const id = embedUrl.match(/pixeldrain\.com\/(?:u|api\/file)\/([A-Za-z0-9]+)/)?.[1]
  if (!id) return null
  return asHttpUrl(`https://pixeldrain.com/api/file/${id}`)
}

export async function extractPixeldrain(embedUrl: string, html: string): Promise<string | null> {
  const direct = pixeldrainDirectUrl(embedUrl)
  if (direct) return direct
  return parseMoeplayHtml(html, embedUrl) ?? parseYouruploadHtml(html, embedUrl)
}

function upstreamRefererFor(url: string): string | null {
  if (url.includes('vidcache.net')) return 'https://www.yourupload.com/'
  if (url.toLowerCase().includes('nekoclouds.com')) return 'https://nekoclouds.com/'
  if (url.includes('.sssrr.org') || url.includes('.trycloudflare.com')) return 'https://abyss.to/'
  return null
}

export function needsUpstreamReferer(url: string): boolean {
  return upstreamRefererFor(url) !== null
}

export const VIDEO_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export function embedPageHeadersFor(url: string): Record<string, string> {
  return { ...getSpoofHeaders(url, 'iframe'), 'User-Agent': VIDEO_UA }
}

export function upstreamHeadersFor(url: string, range?: string): Record<string, string> {
  let referer = upstreamRefererFor(url)
  if (!referer) {
    const parsed = asHttpUrl(url)
    if (parsed) {
      try {
        referer = `${new URL(parsed).origin}/`
      } catch {
        referer = 'https://otakudesu.blog/'
      }
    } else {
      referer = 'https://otakudesu.blog/'
    }
  }
  const headers: Record<string, string> = {
    'User-Agent': VIDEO_UA,
    Referer: referer,
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
  }
  if (range) headers.Range = range
  return headers
}
