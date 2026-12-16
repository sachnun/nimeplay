import { SCRAPE_TIMEOUT_MS } from '@/server/config'
import { fetchText } from '@/server/net/http'
import { getSpoofHeaders } from '@/server/net/spoof'
import { asHttpUrl, isPlaceholderStreamUrl } from '@/modules/extractors/hosts'

export function isOdcloud(url: string): boolean {
  const lower = url.toLowerCase()
  return lower.includes('odcloud.net') || lower.includes('/dstream/odcdn')
}

function parseOdcloudHtml(html: string, base?: string): string | null {
  const candidates = [
    html.match(/videoURL\s*=\s*"([^"]+)"/)?.[1],
    html.match(/videoURL\s*=\s*'([^']+)'/)?.[1],
    html.match(/<source\s+[^>]*src="([^"]+)"/)?.[1],
    html.match(/<source\s+[^>]*src='([^']+)'/)?.[1],
    html.match(/file:\s*"(https?:\/\/[^"]+)"/)?.[1],
    html.match(/file:\s*'([^']+)'/)?.[1],
    html.match(/https?:\/\/[^\s"'<>]+\.mp4[^\s"'<>]*/)?.[0],
  ]
  for (const candidate of candidates) {
    const resolved = asHttpUrl(candidate, base)
    if (resolved && !isPlaceholderStreamUrl(resolved)) return resolved
  }
  return null
}

export async function extractOdcloud(embedUrl: string, html: string): Promise<string | null> {
  const direct = parseOdcloudHtml(html, embedUrl)
  if (direct) return direct
  const res = await fetchText(embedUrl, {
    headers: getSpoofHeaders(embedUrl, 'iframe'),
    timeoutMs: SCRAPE_TIMEOUT_MS,
  })
  if (!res || res.status < 200 || res.status >= 300) return null
  return parseOdcloudHtml(res.text, embedUrl)
}
