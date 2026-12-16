const IV_BYTES = 12

export async function importGcmKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function sealGcm(key: CryptoKey, plaintext: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(plaintext)),
  )
  const sealed = new Uint8Array(IV_BYTES + ciphertext.byteLength)
  sealed.set(iv)
  sealed.set(ciphertext, IV_BYTES)
  return sealed
}

export async function openGcm(key: CryptoKey, sealed: Uint8Array): Promise<Uint8Array | null> {
  if (sealed.byteLength <= IV_BYTES) return null
  try {
    const iv = new Uint8Array(sealed.subarray(0, IV_BYTES))
    const ciphertext = new Uint8Array(sealed.subarray(IV_BYTES))
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
    return new Uint8Array(plaintext)
  } catch {
    return null
  }
}
