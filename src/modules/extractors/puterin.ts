import { Result } from 'effect'
import { Base64, Hex } from 'effect/encoding'
import { fetchText } from '@/server/net/http'
import { CHROME_USER_AGENT } from '@/server/net/spoof'

const PUTERIN_HOSTS = ['puterin.biz', 'putarin.biz']
const PK_TIMEOUT_MS = 6000

export function isPuterin(url: string): boolean {
  try {
    const parsed = new URL(url)
    return PUTERIN_HOSTS.some(host => parsed.hostname.endsWith(host))
  } catch {
    return false
  }
}

export async function extractPuterin(iframeUrl: string, html: string): Promise<string | null> {
  const pxMatch = html.match(/window\.__PX\s*=\s*({[^}]+})/)
  if (!pxMatch?.[1]) return null

  try {
    const px = JSON.parse(pxMatch[1]) as { n: string; d: string; v?: string }
    if (!px.n || !px.d) return null

    const origin = new URL(iframeUrl).origin
    const pkUrl = `${origin}/api/pk?n=${encodeURIComponent(px.n)}`

    const pkRes = await fetchText(pkUrl, {
      headers: {
        'User-Agent': CHROME_USER_AGENT,
        Referer: iframeUrl,
      },
      timeoutMs: PK_TIMEOUT_MS,
    })
    if (!pkRes || pkRes.status < 200 || pkRes.status >= 300) return null
    const keyHex = pkRes.text.trim()
    if (keyHex.length < 64) return null

    const rawResult = Base64.decodeLenient(px.d)
    const keyResult = Hex.decode(keyHex)
    if (Result.isFailure(rawResult) || Result.isFailure(keyResult)) return null
    const raw = rawResult.success
    const iv = raw.subarray(0, 12)
    const ct = raw.subarray(12)

    const key = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(keyResult.success),
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    )
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new Uint8Array(ct),
    )
    const playerConfig = JSON.parse(new TextDecoder().decode(decrypted)) as { file?: string }

    if (!playerConfig.file) return null
    return new URL(playerConfig.file, origin).toString()
  } catch {
    return null
  }
}
