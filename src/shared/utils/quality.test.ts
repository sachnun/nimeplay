import { describe, expect, test } from 'vitest'
import { qualityRank } from '@/shared/utils/quality'

describe('qualityRank', () => {
  test('orders known qualities', () => {
    expect(qualityRank('1080p')).toBe(0)
    expect(qualityRank('720p')).toBe(1)
    expect(qualityRank('480p')).toBe(2)
    expect(qualityRank('360p')).toBe(3)
  })

  test('returns 99 for unknown qualities', () => {
    expect(qualityRank('144p')).toBe(99)
    expect(qualityRank('4k')).toBe(99)
    expect(qualityRank('')).toBe(99)
  })
})
