import { Result } from 'effect'
import { Base64Url } from 'effect/encoding'

export function fromBase64Url(value: string): Uint8Array {
  const decoded = Base64Url.decode(value.replace(/[^A-Za-z0-9_-]/g, ''))
  return Result.isSuccess(decoded) ? decoded.success : new Uint8Array(0)
}

export function toBase64Url(value: Uint8Array | string): string {
  return Base64Url.encode(value)
}
