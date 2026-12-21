import { needsUpstreamReferer, upstreamHeadersFor } from '@/modules/extractors/hosts'
import { MEDIA_UPSTREAM_TIMEOUT_MS } from '@/server/config'

const STRIPPED_ON_RETRY = ['User-Agent', 'Referer', 'Origin', 'Accept', 'Accept-Language']

export function parseTarget(raw: string): URL | null {
  try {
    const target = new URL(raw)
    return ['http:', 'https:'].includes(target.protocol) ? target : null
  } catch {
    return null
  }
}

export function buildHeaders(target: URL, range: string | undefined, extra: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...upstreamHeadersFor(target.toString(), range), ...extra }
  for (const [key, value] of Object.entries(headers)) if (value === '') delete headers[key]
  return headers
}

export function fetchUpstream(target: URL, headers: Record<string, string>): Promise<Response | null> {
  return fetch(target, { headers, signal: AbortSignal.timeout(MEDIA_UPSTREAM_TIMEOUT_MS) }).catch(() => null)
}

export async function fetchWithRetry(target: URL, headers: Record<string, string>): Promise<Response | null> {
  const res = await fetchUpstream(target, headers)
  if (!res || res.ok || res.status === 206) return res
  await res.body?.cancel().catch(() => {})
  const minimal = { ...headers }
  for (const key of STRIPPED_ON_RETRY) delete minimal[key]
  return fetchUpstream(target, minimal)
}

export async function upstreamTotal(target: URL, headers: Record<string, string>): Promise<number | null> {
  const head = await fetch(target, {
    method: 'HEAD',
    headers: buildHeaders(target, undefined, headers),
    signal: AbortSignal.timeout(MEDIA_UPSTREAM_TIMEOUT_MS),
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

export function needsReferer(raw: string): boolean {
  return needsUpstreamReferer(raw)
}
