import { describe, expect, test } from 'vitest'
import { bufferedEndAt, formatDuration, hasFiniteDuration } from '@/player/time'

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

describe('formatDuration', () => {
  test('formats minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(65)).toBe('1:05')
    expect(formatDuration(599)).toBe('9:59')
  })

  test('formats hours with a padded minute segment', () => {
    expect(formatDuration(3600)).toBe('1:00:00')
    expect(formatDuration(3661)).toBe('1:01:01')
  })

  test('clamps invalid input', () => {
    expect(formatDuration(-1)).toBe('0:00')
    expect(formatDuration(Number.NaN)).toBe('0:00')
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
