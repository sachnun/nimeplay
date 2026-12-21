'use server'

import { Schema } from 'effect'
import { getEpisodeInfo, getEpisodeStream } from '@/modules/episodes/player'
import { fetchSkipTimes as fetchAniskip } from '@/modules/episodes/skip'
import type { EpisodeInfo, EpisodeStream, SkipTime } from '@/shared/types/player'
import { decodeInput } from '@/server/validation/decode'
import { positiveInt } from '@/server/validation/numbers'

const episodeNumber = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)))

const episodeRequest = Schema.Struct({
  malId: positiveInt,
  episodeNumber,
})

const streamRequest = Schema.Struct({
  malId: positiveInt,
  episodeNumber,
  quality: Schema.optional(Schema.String),
  fallback: Schema.optional(Schema.Boolean),
})

const skipRequest = Schema.Struct({
  malId: positiveInt,
  episode: positiveInt,
  episodeLength: Schema.Finite.pipe(Schema.check(Schema.isGreaterThan(0))),
})

export async function fetchEpisodeInfo(malId: number, episode: number): Promise<EpisodeInfo | null> {
  const input = decodeInput(episodeRequest, { malId, episodeNumber: episode })
  if (!input) throw new Error('Invalid episode request')
  return getEpisodeInfo(input.malId, input.episodeNumber)
}

export async function fetchEpisodeStream(
  malId: number,
  episode: number,
  quality?: string,
  fallback = false,
): Promise<EpisodeStream | null> {
  const input = decodeInput(streamRequest, { malId, episodeNumber: episode, quality, fallback })
  if (!input) throw new Error('Invalid stream request')
  return getEpisodeStream(input.malId, input.episodeNumber, input.quality?.trim() ?? '', {
    forceMirror: input.fallback === true,
  })
}

export async function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  const input = decodeInput(skipRequest, { malId, episode, episodeLength })
  if (!input) return []
  try {
    return await fetchAniskip(input.malId, input.episode, input.episodeLength)
  } catch {
    return []
  }
}
