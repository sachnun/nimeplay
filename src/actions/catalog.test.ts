import { beforeEach, describe, expect, test, vi } from 'vitest'
import { RECOMMENDATION_HISTORY_LIMIT } from '@/shared/recommendations'

const state = vi.hoisted(() => ({
  listAnimePage: vi.fn(),
  getGenreAnimePage: vi.fn(),
  searchAnime: vi.fn(),
  animeSummaries: vi.fn(),
  getRecommendations: vi.fn(),
  normalizeHistory: vi.fn((history: unknown[]) => history),
}))

vi.mock('@/modules/catalog/pages', () => ({ listAnimePage: state.listAnimePage }))
vi.mock('@/modules/catalog/genres', () => ({ getGenreAnimePage: state.getGenreAnimePage }))
vi.mock('@/modules/catalog/search', () => ({ searchAnime: state.searchAnime }))
vi.mock('@/modules/read-model', () => ({ readAnimeSummaries: state.animeSummaries }))
vi.mock('@/modules/catalog/recommendations', () => ({
  getRecommendations: state.getRecommendations,
  normalizeHistory: state.normalizeHistory,
}))

const { fetchAnimePage, fetchGenrePage, fetchRecommendations, fetchSummaries, searchAnime } = await import(
  '@/actions/catalog'
)

const historyItem = {
  malId: 21,
  episodeNumber: 3,
  currentTime: 120,
  duration: 1440,
  updatedAt: 1_700_000_000_123,
}

describe('catalog actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.listAnimePage.mockResolvedValue({ anime: [], totalPages: 2 })
    state.getGenreAnimePage.mockResolvedValue({ anime: [], totalPages: 3 })
    state.searchAnime.mockResolvedValue([])
    state.animeSummaries.mockResolvedValue([])
    state.getRecommendations.mockResolvedValue({ anime: [], totalPages: 4 })
  })

  test('loads an anime page and rejects invalid page input', async () => {
    await expect(fetchAnimePage('ONGOING', 2)).resolves.toEqual({ anime: [], totalPages: 2 })
    expect(state.listAnimePage).toHaveBeenCalledWith('ONGOING', 2)

    await expect(fetchAnimePage('DROPPED' as never, 1)).rejects.toThrow('Invalid anime page request')
    await expect(fetchAnimePage('ONGOING', 0)).rejects.toThrow('Invalid anime page request')
  })

  test('normalizes search input and skips blank queries', async () => {
    await expect(searchAnime('  one piece  ', ' Action ')).resolves.toEqual([])
    expect(state.searchAnime).toHaveBeenCalledWith({ query: 'one piece', genreSlug: 'action' })

    await expect(searchAnime('   ')).resolves.toEqual([])
    expect(state.searchAnime).toHaveBeenCalledTimes(1)

    await expect(searchAnime(21 as never)).rejects.toThrow('Invalid search request')
  })

  test('loads a genre page and reports unknown genres', async () => {
    await expect(fetchGenrePage('action', 2)).resolves.toEqual({ anime: [], totalPages: 3 })
    expect(state.getGenreAnimePage).toHaveBeenCalledWith('action', 2)

    await expect(fetchGenrePage('   ', 1)).rejects.toThrow('Invalid genre page request')
    state.getGenreAnimePage.mockResolvedValueOnce(null)
    await expect(fetchGenrePage('missing', 1)).rejects.toThrow('Genre not found')
  })

  test('normalizes recommendation history and enforces its limit', async () => {
    await expect(fetchRecommendations([historyItem], 2)).resolves.toEqual({ anime: [], totalPages: 4 })
    expect(state.normalizeHistory).toHaveBeenCalledWith([historyItem])
    expect(state.getRecommendations).toHaveBeenCalledWith([historyItem], 2)

    const tooMany = Array.from({ length: RECOMMENDATION_HISTORY_LIMIT + 1 }, () => historyItem)
    await expect(fetchRecommendations(tooMany, 1)).rejects.toThrow('Too many history items')
    expect(state.getRecommendations).toHaveBeenCalledTimes(1)
  })

  test('filters and caps summary ids', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => index + 1)
    await fetchSummaries([21, 0, 3.5, -1, 7, ...ids] as never[])
    expect(state.animeSummaries).toHaveBeenCalledWith([21, 7, ...ids.slice(0, 98)])

    await expect(fetchSummaries([])).resolves.toEqual([])
    expect(state.animeSummaries).toHaveBeenCalledTimes(1)
    await expect(fetchSummaries(null as never)).rejects.toThrow('Invalid summary request')
  })
})
