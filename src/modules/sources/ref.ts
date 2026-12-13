import { envValue } from '@/server/env'
import { fromBase64Url, toBase64Url } from '@/server/crypto/base64url'

const IV_LENGTH = 12
const KEY_FALLBACK = 'nimeplay-source-key'

interface SourceRef {
  v: string
  e: number
}

let cachedKey: Promise<CryptoKey> | null = null

function keyMaterial(): string {
  return envValue('DATABASE_URL') || envValue('AWS_SECRET_ACCESS_KEY') || KEY_FALLBACK
}

function getKey(): Promise<CryptoKey> {
  if (cachedKey) return cachedKey
  const encoded = new TextEncoder().encode(keyMaterial())
  cachedKey = crypto.subtle
    .digest('SHA-256', encoded)
    .then(digest => crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']))
  return cachedKey
}

export async function encodeSourceRef(value: string, ttlMs?: number, now: number = Date.now()): Promise<string> {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
  const payload: SourceRef = { v: value, e: ttlMs ? now + ttlMs : 0 }
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload))),
  )
  const sealed = new Uint8Array(IV_LENGTH + ciphertext.length)
  sealed.set(iv)
  sealed.set(ciphertext, IV_LENGTH)
  return toBase64Url(sealed)
}

export async function decodeSourceRef(token: string, now: number = Date.now()): Promise<string | null> {
  try {
    const sealed = fromBase64Url(token)
    if (sealed.length <= IV_LENGTH) return null
    const key = await getKey()
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: sealed.slice(0, IV_LENGTH) },
      key,
      sealed.slice(IV_LENGTH),
    )
    const payload = JSON.parse(new TextDecoder().decode(plaintext)) as SourceRef
    if (!payload.v || typeof payload.e !== 'number') return null
    if (payload.e !== 0 && payload.e < now) return null
    return payload.v
  } catch {
    return null
  }
}
