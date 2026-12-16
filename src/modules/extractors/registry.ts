import { PROBE_TIMEOUT_MS, SCRAPE_TIMEOUT_MS } from '@/server/config'
import { fetchText } from '@/server/net/http'
import { extractMega, isMega } from '@/modules/media/mega'
import { extractBlogger, isBlogger } from '@/modules/extractors/blogger'
import {
  asHttpUrl,
  embedPageHeadersFor,
  extractAnimeverse,
  extractDesuDrive,
  extractDesuStream,
  extractFiledon,
  extractMoeplay,
  extractPixeldrain,
  extractYourupload,
  extractYuplod,
  isAnimeverse,
  isDesuDrive,
  isDesuStreamHd,
  isFiledon,
  isMoeplay,
  isPixeldrain,
  isPlaceholderStreamUrl,
  isYourupload,
  isYuplod,
  upstreamHeadersFor,
} from '@/modules/extractors/hosts'
import { extractHydrax, isHydrax } from '@/modules/extractors/hydrax'
import { extractNekoclouds, isNekoclouds } from '@/modules/extractors/nekoclouds'
import { extractOdcloud, isOdcloud } from '@/modules/extractors/odcloud'
import { extractPuterin, isPuterin } from '@/modules/extractors/puterin'
import { extractVidhide, isVidhide } from '@/modules/extractors/vidhide'

interface HostExtractor {
  readonly matches: (url: string) => boolean
  readonly extract: (url: string, html: string) => Promise<string | null> | string | null
}

const HOST_EXTRACTORS: HostExtractor[] = [
  { matches: isNekoclouds, extract: extractNekoclouds },
  { matches: isOdcloud, extract: extractOdcloud },
  { matches: isVidhide, extract: extractVidhide },
  { matches: isAnimeverse, extract: extractAnimeverse },
  { matches: isPixeldrain, extract: extractPixeldrain },
  { matches: isDesuStreamHd, extract: extractDesuStream },
  { matches: isDesuDrive, extract: extractDesuDrive },
  { matches: isMoeplay, extract: extractMoeplay },
  { matches: isYuplod, extract: extractYuplod },
  { matches: isYourupload, extract: extractYourupload },
  { matches: isFiledon, extract: extractFiledon },
  { matches: isPuterin, extract: extractPuterin },
  { matches: isBlogger, extract: extractBlogger },
  { matches: isHydrax, extract: extractHydrax },
]

class ExtractorRegistry {
  private readonly extractors: readonly HostExtractor[]

  constructor(extractors: readonly HostExtractor[] = HOST_EXTRACTORS) {
    this.extractors = extractors
  }

  async extractKnownHost(embedUrl: string, html: string): Promise<string | null> {
    const extractor = this.extractors.find(candidate => candidate.matches(embedUrl))
    if (!extractor) return null
    try {
      return await extractor.extract(embedUrl, html)
    } catch {
      return null
    }
  }
}

const extractorRegistry = new ExtractorRegistry()

async function fetchEmbedHtml(embedUrl: string): Promise<string> {
  const res = await fetchText(embedUrl, {
    headers: embedPageHeadersFor(embedUrl),
    timeoutMs: SCRAPE_TIMEOUT_MS,
  })
  return res?.text ?? ''
}

async function extractFallbackHost(embedUrl: string, html: string): Promise<string | null> {
  const mp4Url = asHttpUrl(html.match(/<source\s+[^>]*src="([^"]*googlevideo[^"]*)"/)?.[1], embedUrl)
  if (mp4Url && !isPlaceholderStreamUrl(mp4Url)) return mp4Url
  const ogVideo = asHttpUrl(html.match(/og:video[^>]+content="([^"]+)"/)?.[1], embedUrl)
  if (ogVideo && !isPlaceholderStreamUrl(ogVideo)) return ogVideo
  const jwFile = asHttpUrl(html.match(/file:\s*'([^']+)'/)?.[1], embedUrl)
  if (jwFile && !isPlaceholderStreamUrl(jwFile)) return jwFile
  const jwFileDouble = asHttpUrl(html.match(/file:\s*"([^"]+)"/)?.[1], embedUrl)
  if (jwFileDouble && !isPlaceholderStreamUrl(jwFileDouble)) return jwFileDouble
  try {
    return await extractDesuDrive(embedUrl, html)
  } catch {
    return null
  }
}

export async function probeStream(
  url: string,
  headers?: Record<string, string>,
): Promise<{ kind: 'hls' | 'file'; ok: boolean }> {
  const playlist = /\.m3u8($|\?)/i.test(url)
  const request = { ...upstreamHeadersFor(url, playlist ? undefined : 'bytes=0-15'), ...headers }
  for (const [key, value] of Object.entries(request)) {
    if (value === '') delete request[key]
  }
  const res = await fetchText(url, { headers: request, timeoutMs: PROBE_TIMEOUT_MS })
  if (!res) return { kind: playlist ? 'hls' : 'file', ok: false }
  const contentType = (res.headers['content-type'] || '').toLowerCase()
  const ok = (res.status >= 200 && res.status < 300) || res.status === 206
  return { kind: playlist || contentType.includes('mpegurl') ? 'hls' : 'file', ok }
}

export async function extractStreamUrl(embedUrl: string): Promise<string | null> {
  if (isPlaceholderStreamUrl(embedUrl)) return null
  if (isMega(embedUrl)) {
    const direct = await extractMega(embedUrl)
    if (!direct || isPlaceholderStreamUrl(direct)) return null
    return asHttpUrl(direct)
  }
  if (/\.(m3u8|mp4|mkv|webm)(\?|$)/i.test(embedUrl)) {
    const direct = asHttpUrl(embedUrl)
    if (!direct || isPlaceholderStreamUrl(direct)) return null
    return direct
  }
  const html = await fetchEmbedHtml(embedUrl)
  if (!html) return null
  const direct =
    (await extractorRegistry.extractKnownHost(embedUrl, html)) ?? (await extractFallbackHost(embedUrl, html))
  if (!direct || isPlaceholderStreamUrl(direct)) return null
  return asHttpUrl(direct)
}
