import { Option, Schema } from 'effect'

export function decodeInput<S extends Schema.ConstraintDecoder<unknown>>(schema: S, input: unknown): S['Type'] | null {
  return Option.getOrNull(Schema.decodeUnknownOption(schema)(input))
}
