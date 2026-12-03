import { Effect, ManagedRuntime } from 'effect'
import { Digest } from 'effect/crypto'

const runtime = ManagedRuntime.make(Digest.layerWebCrypto)

export function md5Hex(input: Uint8Array): string {
  return runtime.runSync(Effect.flatMap(Digest.Digest, (digest) => digest.digestHex(Digest.md5, input)))
}
