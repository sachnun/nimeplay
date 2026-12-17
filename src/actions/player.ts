'use server'

import { Option, Schema } from 'effect'
import { getEpisodeInfo, getEpisodeStream } from '@/modules/episodes/player'
import { fetchSkipTimes as fetchAniskip } from '@/modules/episodes/skip'
import type { EpisodeInfo, EpisodeStream, SkipTime } from '@/shared/types/player'

const positiveInt = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const episodeNumber = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)))

const episodeRequest = Schema.Struct({
  malId: positiveInt,
  episodeNumber,
})

const streamRequest = Schema.Struct({
  malId: positiveInt,
  episodeNumber,
  quality: Schema.optional(Schema.String),
})

const skipRequest = Schema.Struct({
  malId: positiveInt,
  episode: positiveInt,
  episodeLength: Schema.Finite.pipe(Schema.check(Schema.isGreaterThan(0))),
})

function decode<S extends Schema.ConstraintDecoder<unknown>>(schema: S, input: unknown): S['Type'] | null {
  return Option.getOrNull(Schema.decodeUnknownOption(schema)(input))
}

export async function fetchEpisodeInfo(malId: number, episode: number): Promise<EpisodeInfo | null> {
  const input = decode(episodeRequest, { malId, episodeNumber: episode })
  if (!input) throw new Error('Invalid episode request')
  return getEpisodeInfo(input.malId, input.episodeNumber)
}

export async function fetchEpisodeStream(
  malId: number,
  episode: number,
  quality?: string,
): Promise<EpisodeStream | null> {
  const input = decode(streamRequest, { malId, episodeNumber: episode, quality })
  if (!input) throw new Error('Invalid stream request')
  return getEpisodeStream(input.malId, input.episodeNumber, input.quality?.trim() ?? '')
}

export async function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  const input = decode(skipRequest, { malId, episode, episodeLength })
  if (!input) return []
  try {
    return await fetchAniskip(input.malId, input.episode, input.episodeLength)
  } catch {
    return []
  }
}
