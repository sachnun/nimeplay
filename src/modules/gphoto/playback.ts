import { env } from 'cloudflare:workers'
import { getGphotoAccessToken, refreshGphotoAccessToken } from '@/modules/gphoto/auth'
import { gphotoVideoUrl, isGphotoPlaybackUrl, needsGphotoBearer } from '@/modules/gphoto/hls'
import { createStreamToken, STREAM_TOKEN_TTL_MS } from '@/modules/media/stream-token'

const DIRECT_RESOLVE_TIMEOUT_MS = 15_000

function authData(): string {
  const data = (env as { GPHOTO_AUTH_DATA?: string }).GPHOTO_AUTH_DATA ?? process.env.GPHOTO_AUTH_DATA ?? ''
  if (!data) throw new Error('GPHOTO_AUTH_DATA is not set')
  return data
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

function fetchGphotoDirect(target: URL, token: string | null): Promise<Response> {
  return fetch(target, {
    headers: {
      Accept: '*/*',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(DIRECT_RESOLVE_TIMEOUT_MS),
  })
}

export async function resolveGphotoPlaybackUrl(rawUrl: string): Promise<string | null> {
  if (!isGphotoPlaybackUrl(rawUrl)) return null
  const target = new URL(rawUrl)
  const auth = authData()
  let token: string | null = null
  if (needsGphotoBearer(rawUrl)) token = (await getGphotoAccessToken(auth)).value
  let response = await fetchGphotoDirect(target, token)
  if (response.status === 401 && token) {
    await response.body?.cancel().catch(() => {})
    token = (await refreshGphotoAccessToken(auth)).value
    response = await fetchGphotoDirect(target, token)
  }
  if (!isRedirect(response.status)) {
    await response.body?.cancel().catch(() => {})
    return null
  }
  const location = response.headers.get('location')
  await response.body?.cancel().catch(() => {})
  if (!location) return null
  const redirect = new URL(location, target).toString()
  return isGphotoPlaybackUrl(redirect) ? redirect : null
}

export async function gphotoPlayPath(
  mediaKey: string,
  contentVersion?: number | null,
  height?: number | null,
  ttlMs: number = STREAM_TOKEN_TTL_MS,
): Promise<string> {
  const url = gphotoVideoUrl(mediaKey, contentVersion, height)
  const direct = await resolveGphotoPlaybackUrl(url).catch(() => null)
  if (direct) return direct
  const id = await createStreamToken(url, undefined, undefined, ttlMs, true)
  return `/media/stream/${id}.mp4`
}
