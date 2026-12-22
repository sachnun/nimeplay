import { Effect } from 'effect'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NetError } from '@/server/net/rate'

const state = vi.hoisted(() => ({
  loadScrapedEpisode: vi.fn(),
}))

vi.mock('@/modules/episodes/scraped', () => ({
  loadScrapedEpisode: state.loadScrapedEpisode,
}))
vi.mock('@/server/runtime', async () => {
  const effect = await import('effect')
  return {
    runApp: (value: unknown) => effect.Effect.runPromise(value as never),
  }
})

const { collectVideoCandidates } = await import('./candidates')

const animeinRef = { id: 1, slug: 'animein:6103-episode-128-314199', source: 'animein' }
const refs = [
  animeinRef,
  { id: 2, slug: 'otakudesu:knwkt-episode-1-sub-indo', source: 'otakudesu' },
]

const scraped = {
  title: 'Episode 128',
  animeSlug: '6103',
  animeTitle: 'Renegade Immortal',
  mirrors: [{ quality: '720p', sources: [{ name: 'RAPSODI', dataContent: 'sealed-source' }] }],
  episodeNav: [],
  thumbnail: '',
}

describe('collectVideoCandidates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('returns candidates from scraped mirrors', async () => {
    state.loadScrapedEpisode.mockReturnValue(Effect.succeed(scraped))

    const result = await collectVideoCandidates([animeinRef])

    expect(result.scrapeError).toBeNull()
    expect(result.candidates).toHaveLength(1)
    expect(result.episodeCount).toBe(1)
    expect(result.scrapedCount).toBe(1)
    expect(result.mirrorCount).toBe(1)
    expect(result.sourceCount).toBe(1)
    expect(result.candidates[0]).toMatchObject({
      dataContent: 'sealed-source',
      quality: '720p',
      name: 'RAPSODI',
      episodeId: 1,
      source: 'animein',
    })
  })

  test('preserves the scrape error when no candidates are found', async () => {
    const error = new NetError({
      host: 'xyz-api.animein.net',
      status: 403,
      message: 'Cloudflare challenge',
      retryAfterMs: 0,
    })
    state.loadScrapedEpisode.mockReturnValue(Effect.fail(error))

    const result = await collectVideoCandidates([animeinRef])

    expect(result.candidates).toEqual([])
    expect(result.scrapeError).toBe(error)
    expect(result.scrapedCount).toBe(0)
  })

  test('keeps candidates from successful sources when another scrape fails', async () => {
    const error = new NetError({
      host: 'otakudesu.blog',
      status: 503,
      message: 'HTTP 503',
      retryAfterMs: 0,
    })
    state.loadScrapedEpisode
      .mockReturnValueOnce(Effect.succeed(scraped))
      .mockReturnValueOnce(Effect.fail(error))

    const result = await collectVideoCandidates(refs)

    expect(result.candidates).toHaveLength(1)
    expect(result.candidates[0]?.episodeId).toBe(1)
    expect(result.scrapeError).toBe(error)
  })

  test('deduplicates identical candidate mirrors across episode sources', async () => {
    state.loadScrapedEpisode.mockReturnValue(Effect.succeed(scraped))

    const result = await collectVideoCandidates(refs)

    expect(result.candidates).toHaveLength(1)
    expect(result.candidates[0]).toMatchObject({
      dataContent: 'sealed-source',
      name: 'RAPSODI',
      episodeId: 1,
      source: 'animein',
    })
  })
})
