import { describe, expect, test } from 'vitest'
import type { EpisodeMeta } from '@/shared/types/player'
import { buildFallbackOrder, findDefaultQuality, listQualityLevels } from '@/player/quality'

const qualities = ['480p', '1080p', '1080p', '720p']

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
