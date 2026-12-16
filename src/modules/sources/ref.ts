import { requireEnv } from '@/server/env'
import { fromBase64Url, toBase64Url } from '@/server/crypto/base64url'
import { importGcmKey, openGcm, sealGcm } from '@/server/crypto/gcm'

interface SourceRef {
  v: string
  e: number
}

let cachedKey: Promise<CryptoKey> | null = null

function getKey(): Promise<CryptoKey> {
  cachedKey ??= importGcmKey(`nimeplay-source-ref:${requireEnv('STREAM_TOKEN_SECRET')}`)
  return cachedKey
}

export async function encodeSourceRef(value: string, ttlMs?: number, now: number = Date.now()): Promise<string> {
  const key = await getKey()
  const payload: SourceRef = { v: value, e: ttlMs ? now + ttlMs : 0 }
  const plaintext = new TextEncoder().encode(JSON.stringify(payload))
  return toBase64Url(await sealGcm(key, plaintext))
}

export async function decodeSourceRef(token: string, now: number = Date.now()): Promise<string | null> {
  try {
    const key = await getKey()
    const plaintext = await openGcm(key, fromBase64Url(token))
    if (!plaintext) return null
    const payload = JSON.parse(new TextDecoder().decode(plaintext)) as SourceRef
    if (!payload.v || typeof payload.e !== 'number') return null
    if (payload.e !== 0 && payload.e < now) return null
    return payload.v
  } catch {
    return null
  }
}
