import { Layer, ManagedRuntime } from 'effect'
import { Cipher, Digest, SecureRandom } from 'effect/crypto'

const cryptoLayer = Layer.mergeAll(
  Digest.layerWebCrypto,
  Cipher.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
)

export const cryptoRuntime = ManagedRuntime.make(cryptoLayer)
