import { Option, Schema } from 'effect'

export const PageParam = Schema.NumberFromString.pipe(
  Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)),
)

export const MalIdParam = PageParam

export const EpisodeParam = Schema.NumberFromString.pipe(
  Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
)

export function decode<S extends Schema.ConstraintDecoder<unknown>>(schema: S, input: unknown): S['Type'] | null {
  return Option.getOrNull(Schema.decodeUnknownOption(schema)(input))
}

export function queryOf(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams)
}

export function decodeQuery<S extends Schema.ConstraintDecoder<unknown>>(schema: S, request: Request): S['Type'] | null {
  return decode(schema, queryOf(request))
}
