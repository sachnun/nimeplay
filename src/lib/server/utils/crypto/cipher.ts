import { Layer, ManagedRuntime } from 'effect'
import { Cipher, SecureRandom } from 'effect/crypto'

const runtime = ManagedRuntime.make(Cipher.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))
const cipher = runtime.runSync(Cipher.Cipher)

export interface CtrCipher {
  readonly encrypt: (iv: Uint8Array, data: Uint8Array) => Promise<Uint8Array>
  readonly decrypt: (iv: Uint8Array, data: Uint8Array) => Promise<Uint8Array>
}

export function createCtrCipher(keyBytes: Uint8Array): CtrCipher {
  const algorithm = keyBytes.length === 32 ? Cipher.aes256Ctr : Cipher.aes128Ctr
  const key = runtime.runSync(Cipher.key(algorithm, keyBytes))
  return {
    encrypt: (iv, data) => runtime.runPromise(cipher.encrypt(key, data, { iv })),
    decrypt: (iv, data) => runtime.runPromise(cipher.decrypt(key, data, { iv })),
  }
}
