import { Effect } from 'effect'
import { Digest } from 'effect/crypto'
import { cryptoRuntime } from '@/server/crypto/runtime'

export function md5Hex(input: Uint8Array): string {
  return cryptoRuntime.runSync(Effect.flatMap(Digest.Digest, digest => digest.digestHex(Digest.md5, input)))
}
