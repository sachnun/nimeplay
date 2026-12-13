import { describe, expect, test } from 'vitest'
import type { EpisodeMeta } from '@/shared/types/player'
import {
  bufferedEndAt,
  buildFallbackOrder,
  findDefaultQuality,
  formatTime,
  hasFiniteDuration,
  listQualityLevels,
} from '@/player/media'

const qualities = ['480p', '1080p', '1080p', '720p']

function video(currentTime: number, ranges: [number, number][]): HTMLVideoElement {
  return {
    currentTime,
    buffered: {
      length: ranges.length,
      start: (index: number) => ranges[index]?.[0] ?? 0,
      end: (index: number) => ranges[index]?.[1] ?? 0,
    },
  } as unknown as HTMLVideoElement
}

describe('hasFiniteDuration', () => {
  test('accepts positive finite durations', () => {
    expect(hasFiniteDuration({ duration: 100 } as HTMLVideoElement)).toBe(true)
  })

  test('rejects missing, zero and non finite durations', () => {
    expect(hasFiniteDuration(null)).toBe(false)
    expect(hasFiniteDuration(undefined)).toBe(false)
    expect(hasFiniteDuration({ duration: 0 } as HTMLVideoElement)).toBe(false)
    expect(hasFiniteDuration({ duration: Number.NaN } as HTMLVideoElement)).toBe(false)
    expect(hasFiniteDuration({ duration: Number.POSITIVE_INFINITY } as HTMLVideoElement)).toBe(false)
  })
})

describe('formatTime', () => {
  test('formats minutes and seconds', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(599)).toBe('9:59')
  })

  test('formats hours with a padded minute segment', () => {
    expect(formatTime(3600)).toBe('1:00:00')
    expect(formatTime(3661)).toBe('1:01:01')
  })

  test('clamps invalid input', () => {
    expect(formatTime(-1)).toBe('0:00')
    expect(formatTime(Number.NaN)).toBe('0:00')
  })
})

describe('buildFallbackOrder', () => {
  test('starts at the requested quality then rotates through the rest', () => {
    expect(buildFallbackOrder(qualities, '480p')).toEqual(['480p', '1080p', '720p'])
  })

  test('deduplicates repeated qualities', () => {
    expect(buildFallbackOrder(qualities, '1080p')).toEqual(['1080p', '720p', '480p'])
  })

  test('keeps the sorted order when the requested quality is unknown', () => {
    expect(buildFallbackOrder(qualities, '144p')).toEqual(['1080p', '720p', '480p'])
  })

  test('returns an empty list for no sources', () => {
    expect(buildFallbackOrder([], '720p')).toEqual([])
  })
})

describe('listQualityLevels', () => {
  test('returns one entry per quality ordered best first', () => {
    expect(listQualityLevels(qualities)).toEqual(['1080p', '720p', '480p'])
  })
})

describe('findDefaultQuality', () => {
  test('prefers 720p then falls back', () => {
    expect(findDefaultQuality({ qualities } as unknown as EpisodeMeta)).toBe('720p')
  })

  test('returns null when there are no qualities', () => {
    expect(findDefaultQuality({ qualities: [] } as unknown as EpisodeMeta)).toBeNull()
  })
})

describe('bufferedEndAt', () => {
  test('returns the end of the buffered range covering the playhead', () => {
    expect(bufferedEndAt(video(5, [[0, 10], [20, 30]]))).toBe(10)
    expect(bufferedEndAt(video(25, [[0, 10], [20, 30]]))).toBe(30)
  })

  test('never returns less than the current time', () => {
    expect(bufferedEndAt(video(5, []))).toBe(5)
    expect(bufferedEndAt(video(50, [[0, 10]]))).toBe(50)
  })
})
