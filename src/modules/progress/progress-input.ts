import { Schema } from 'effect'
import { PROGRESS_MAX_ITEMS, PROGRESS_MAX_REMOVALS } from '@/shared/progress'
import { decodeInput } from '@/server/validation/decode'
import { nonNegativeNumber, positiveInt, positiveNumber } from '@/server/validation/numbers'

export interface ProgressSaveItem {
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  updatedAt: number
  latestEpisode: number | null
}

export interface ProgressEpisodeRef {
  malId: number
  episodeNumber: number
}

const progressItem = Schema.Struct({
  malId: positiveInt,
  episodeNumber: positiveInt,
  currentTime: nonNegativeNumber,
  duration: positiveNumber,
  updatedAt: Schema.Finite.pipe(
    Schema.check(Schema.isGreaterThanOrEqualTo(1), Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)),
  ),
  latestEpisode: Schema.optional(Schema.Unknown),
})

const progressEpisodeRef = Schema.Struct({
  malId: positiveInt,
  episodeNumber: positiveInt,
})

const progressItems = Schema.Array(Schema.Unknown)
const progressRemovals = Schema.Array(Schema.Unknown)
const progressEpisodeRemovals = Schema.Array(Schema.Unknown)

export function parseProgressMalId(input: unknown): number {
  const malId = decodeInput(positiveInt, input)
  if (malId === null) throw new Error('Invalid progress malId')
  return malId
}

export function parseProgressItems(input: unknown): ProgressSaveItem[] {
  const raw = decodeInput(progressItems, input)
  if (!raw) throw new Error('Invalid progress items')
  if (raw.length > PROGRESS_MAX_ITEMS) throw new Error('Too many progress items')

  const items: ProgressSaveItem[] = []
  for (const value of raw) {
    const item = decodeInput(progressItem, value)
    if (!item) continue
    const latestEpisode = item.latestEpisode == null ? null : Number(item.latestEpisode)
    items.push({
      malId: item.malId,
      episodeNumber: item.episodeNumber,
      currentTime: item.currentTime,
      duration: item.duration,
      updatedAt: Math.floor(item.updatedAt),
      latestEpisode: Number.isInteger(latestEpisode) ? latestEpisode : null,
    })
  }
  return items
}

export function parseProgressRemovals(input: unknown): number[] {
  const raw = decodeInput(progressRemovals, input)
  if (!raw) throw new Error('Invalid progress ids')

  const ids = new Set<number>()
  for (const value of raw) {
    const id = decodeInput(positiveInt, value)
    if (id === null) throw new Error('Invalid progress id')
    ids.add(id)
  }
  if (ids.size === 0) throw new Error('Missing progress ids')
  if (ids.size > PROGRESS_MAX_REMOVALS) throw new Error('Too many progress ids')
  return [...ids]
}

export function parseProgressEpisodeRemovals(input: unknown): ProgressEpisodeRef[] {
  const raw = decodeInput(progressEpisodeRemovals, input)
  if (!raw) throw new Error('Invalid progress episodes')
  if (raw.length === 0) throw new Error('Missing progress episodes')
  if (raw.length > PROGRESS_MAX_REMOVALS) throw new Error('Too many progress episodes')

  const refs = new Map<string, ProgressEpisodeRef>()
  for (const value of raw) {
    const ref = decodeInput(progressEpisodeRef, value)
    if (!ref) throw new Error('Invalid progress episode')
    refs.set(`${ref.malId}:${ref.episodeNumber}`, ref)
  }
  return [...refs.values()]
}
