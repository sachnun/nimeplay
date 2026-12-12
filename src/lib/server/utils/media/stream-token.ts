const TOKEN_VERSION = 1
const IV_BYTES = 12
const TTL_MS = 12 * 60 * 60 * 1000
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,4096}$/

export const STREAM_TOKEN_TTL_MS = TTL_MS

export interface StreamLink {
  url: string
  headers?: Record<string, string>
  megaKey?: string
  expires: number
}

let keyPromise: Promise<CryptoKey> | undefined

function secret(): string {
  const value = process.env.STREAM_TOKEN_SECRET
  if (!value || value.length < 32) throw new Error('STREAM_TOKEN_SECRET must be set to at least 32 characters')
  return value
}

async function tokenKey(): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret()))
    return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
  })()
  return keyPromise
}

function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function isStreamToken(value: string): boolean {
  return TOKEN_PATTERN.test(value)
}

export async function createStreamToken(
  url: string,
  headers?: Record<string, string>,
  megaKey?: string,
  ttlMs: number = TTL_MS,
): Promise<string> {
  if (!url) throw new Error('stream token needs a url')
  const link: StreamLink = { url, expires: Date.now() + ttlMs }
  if (headers && Object.keys(headers).length > 0) link.headers = headers
  if (megaKey) link.megaKey = megaKey

  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const plaintext = new TextEncoder().encode(JSON.stringify({ v: TOKEN_VERSION, ...link }))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(), plaintext)
  const token = new Uint8Array(IV_BYTES + ciphertext.byteLength)
  token.set(iv)
  token.set(new Uint8Array(ciphertext), IV_BYTES)
  return base64url(token)
}

export async function readStreamToken(token: string): Promise<StreamLink | null> {
  if (!isStreamToken(token)) return null
  try {
    const bytes = fromBase64url(token)
    if (bytes.byteLength <= IV_BYTES) return null
    const iv = new Uint8Array(bytes.subarray(0, IV_BYTES))
    const ciphertext = new Uint8Array(bytes.subarray(IV_BYTES))
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await tokenKey(), ciphertext)
    const decoded = JSON.parse(new TextDecoder().decode(plaintext)) as Partial<StreamLink> & { v?: number }
    if (decoded.v !== TOKEN_VERSION || typeof decoded.url !== 'string' || typeof decoded.expires !== 'number') return null
    if (decoded.expires <= Date.now()) return null
    return {
      url: decoded.url,
      expires: decoded.expires,
      ...(decoded.headers ? { headers: decoded.headers } : {}),
      ...(decoded.megaKey ? { megaKey: decoded.megaKey } : {}),
    }
  } catch {
    return null
  }
}
