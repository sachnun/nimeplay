import { Cipher } from 'effect/crypto'
import { cryptoRuntime } from '@/server/crypto/runtime'

const cipher = cryptoRuntime.runSync(Cipher.Cipher)

interface CtrCipher {
  readonly encrypt: (iv: Uint8Array, data: Uint8Array) => Promise<Uint8Array>
  readonly decrypt: (iv: Uint8Array, data: Uint8Array) => Promise<Uint8Array>
}

export function createCtrCipher(keyBytes: Uint8Array): CtrCipher {
  const algorithm = keyBytes.length === 32 ? Cipher.aes256Ctr : Cipher.aes128Ctr
  const key = cryptoRuntime.runSync(Cipher.key(algorithm, keyBytes))
  return {
    encrypt: (iv, data) => cryptoRuntime.runPromise(cipher.encrypt(key, data, { iv })),
    decrypt: (iv, data) => cryptoRuntime.runPromise(cipher.decrypt(key, data, { iv })),
  }
}
