import { requireEnv } from '@/server/env'
import { fromBase64Url, toBase64Url } from '@/server/crypto/base64url'
import { importGcmKey, openGcm, sealGcm } from '@/server/crypto/gcm'

const TOKEN_VERSION = 1
const TTL_MS = 12 * 60 * 60 * 1000
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,4096}$/
const MIN_SECRET_LENGTH = 32

export const STREAM_TOKEN_TTL_MS = TTL_MS

interface StreamLink {
  url: string
  headers?: Record<string, string>
  megaKey?: string
  gphoto?: boolean
  expires: number
}

let keyPromise: Promise<CryptoKey> | undefined

function tokenKey(): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const secret = requireEnv('STREAM_TOKEN_SECRET')
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(`STREAM_TOKEN_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`)
    }
    return importGcmKey(secret)
  })()
  return keyPromise
}

export function isStreamToken(value: string): boolean {
  return TOKEN_PATTERN.test(value)
}

export async function createStreamToken(
  url: string,
  headers?: Record<string, string>,
  megaKey?: string,
  ttlMs: number = TTL_MS,
  gphoto = false,
): Promise<string> {
  if (!url) throw new Error('stream token needs a url')
  const link: StreamLink = { url, expires: Date.now() + ttlMs }
  if (headers && Object.keys(headers).length > 0) link.headers = headers
  if (megaKey) link.megaKey = megaKey
  if (gphoto) link.gphoto = true

  const plaintext = new TextEncoder().encode(JSON.stringify({ v: TOKEN_VERSION, ...link }))
  return toBase64Url(await sealGcm(await tokenKey(), plaintext))
}

export async function readStreamToken(token: string): Promise<StreamLink | null> {
  if (!isStreamToken(token)) return null
  try {
    const plaintext = await openGcm(await tokenKey(), fromBase64Url(token))
    if (!plaintext) return null
    const decoded = JSON.parse(new TextDecoder().decode(plaintext)) as Partial<StreamLink> & { v?: number }
    if (decoded.v !== TOKEN_VERSION || typeof decoded.url !== 'string' || typeof decoded.expires !== 'number') return null
    if (decoded.expires <= Date.now()) return null
    return {
      url: decoded.url,
      expires: decoded.expires,
      ...(decoded.headers ? { headers: decoded.headers } : {}),
      ...(decoded.megaKey ? { megaKey: decoded.megaKey } : {}),
      ...(decoded.gphoto ? { gphoto: true } : {}),
    }
  } catch {
    return null
  }
}
