import { gphotoVideoUrl } from '@/modules/gphoto/hls'
import { createStreamToken, STREAM_TOKEN_TTL_MS } from '@/modules/media/stream-token'

export async function gphotoPlayPath(
  mediaKey: string,
  contentVersion?: number | null,
  height?: number | null,
  ttlMs: number = STREAM_TOKEN_TTL_MS,
): Promise<string> {
  const url = gphotoVideoUrl(mediaKey, contentVersion, height)
  const id = await createStreamToken(url, undefined, undefined, ttlMs, true)
  return `/media/stream/${id}.mp4`
}
