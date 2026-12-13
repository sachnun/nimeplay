import { describe, expect, test } from 'vitest'
import { orderCandidates } from '@/modules/media/candidates'

const mirrors = [
  { quality: '480p', sources: [{ name: 'mega', dataContent: '480-mega' }] },
  {
    quality: '720p',
    sources: [
      { name: 'mega', dataContent: '720-mega' },
      { name: 'animeverse', dataContent: '720-animeverse' },
    ],
  },
  { quality: '1080p', sources: [{ name: 'mega', dataContent: '1080-mega' }] },
]

const candidates = mirrors.flatMap(mirror =>
  mirror.sources.map(source => ({ dataContent: source.dataContent, quality: mirror.quality, name: source.name })),
)

describe('orderCandidates', () => {
  test('promotes the default candidate to the front', () => {
    const ordered = orderCandidates(candidates, mirrors, '')
    expect(ordered[0]?.dataContent).toBe('720-animeverse')
    expect(ordered).toHaveLength(candidates.length)
  })

  test('keeps every candidate exactly once', () => {
    const ordered = orderCandidates(candidates, mirrors, '')
    expect([...ordered].map(c => c.dataContent).toSorted()).toEqual(
      candidates.map(c => c.dataContent).toSorted(),
    )
  })

  test('honours a matching quality preference', () => {
    const ordered = orderCandidates(candidates, mirrors, '1080p')
    expect(ordered).toEqual([{ dataContent: '1080-mega', quality: '1080p', name: 'mega' }])
  })

  test('keeps every mirror of the preferred quality for server side fallback', () => {
    const ordered = orderCandidates(candidates, mirrors, '720p')
    expect(ordered.map(candidate => candidate.dataContent)).toEqual(['720-animeverse', '720-mega'])
  })

  test('promotes the preferred quality over the default', () => {
    const ordered = orderCandidates(candidates, mirrors, '480p')
    expect(ordered).toEqual([{ dataContent: '480-mega', quality: '480p', name: 'mega' }])
  })

  test('falls back to the default when the preference matches nothing', () => {
    const ordered = orderCandidates(candidates, mirrors, '144p')
    expect(ordered[0]?.dataContent).toBe('720-animeverse')
  })

  test('returns the original list when no default can be selected', () => {
    const ordered = orderCandidates(candidates, [], '')
    expect(ordered).toEqual(candidates)
  })
})
