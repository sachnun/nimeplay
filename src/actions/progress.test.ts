import { beforeEach, describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  session: null as { user?: { id?: string } } | null,
  loadProgress: vi.fn(),
  loadAnimeProgress: vi.fn(),
  saveProgress: vi.fn(),
  removeProgress: vi.fn(),
  removeEpisodeProgress: vi.fn(),
  clearProgress: vi.fn(),
}))

vi.mock('@/server/auth/server', () => ({
  authSession: async () => state.session,
  neonAuth: () => ({}),
}))

vi.mock('@/modules/progress/store', () => ({
  loadProgress: (...args: unknown[]) => state.loadProgress(...args),
  loadAnimeProgress: (...args: unknown[]) => state.loadAnimeProgress(...args),
  saveProgress: (...args: unknown[]) => state.saveProgress(...args),
  removeProgress: (...args: unknown[]) => state.removeProgress(...args),
  removeEpisodeProgress: (...args: unknown[]) => state.removeEpisodeProgress(...args),
  clearProgress: (...args: unknown[]) => state.clearProgress(...args),
}))

const { clearProgress, readAnimeProgress, readProgress, removeEpisodeProgress, removeProgress, saveProgress } =
  await import('@/actions/progress')

const item = {
  malId: 21,
  episodeNumber: 3,
  currentTime: 120,
  duration: 1440,
  updatedAt: 1_700_000_000_123,
}

describe('progress actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.session = { user: { id: 'user-1' } }
    state.loadProgress.mockResolvedValue({ status: 'data', data: [], etag: 'W/"0-0"' })
    state.loadAnimeProgress.mockResolvedValue({ status: 'data', data: [], etag: 'W/"0-0"' })
  })

  test('loads progress for the session user and passes a bounded etag', async () => {
    await expect(readProgress('W/"1-2"')).resolves.toEqual({ status: 'data', data: [], etag: 'W/"0-0"' })
    expect(state.loadProgress).toHaveBeenCalledWith('user-1', 'W/"1-2"')

    await readProgress('x'.repeat(201))
    expect(state.loadProgress).toHaveBeenLastCalledWith('user-1', null)
  })

  test('loads per-anime progress with validated anime id and bounded etag', async () => {
    await expect(readAnimeProgress(21, 'W/"1-2"')).resolves.toEqual({
      status: 'data',
      data: [],
      etag: 'W/"0-0"',
    })
    expect(state.loadAnimeProgress).toHaveBeenCalledWith('user-1', 21, 'W/"1-2"')

    await readAnimeProgress(21, 'x'.repeat(201))
    expect(state.loadAnimeProgress).toHaveBeenLastCalledWith('user-1', 21, null)

    await expect(readAnimeProgress(0)).rejects.toThrow('Invalid progress malId')
    await expect(readAnimeProgress(2.5)).rejects.toThrow('Invalid progress malId')
  })

  test('rejects unauthenticated calls before touching the store', async () => {
    state.session = null
    await expect(readProgress()).rejects.toThrow('Unauthorized')
    await expect(readAnimeProgress(21)).rejects.toThrow('Unauthorized')
    await expect(saveProgress([item])).rejects.toThrow('Unauthorized')
    await expect(removeProgress([21])).rejects.toThrow('Unauthorized')
    await expect(removeEpisodeProgress([{ malId: 21, episodeNumber: 3 }])).rejects.toThrow('Unauthorized')
    await expect(clearProgress()).rejects.toThrow('Unauthorized')
    expect(state.loadProgress).not.toHaveBeenCalled()
    expect(state.loadAnimeProgress).not.toHaveBeenCalled()
    expect(state.saveProgress).not.toHaveBeenCalled()
    expect(state.removeProgress).not.toHaveBeenCalled()
    expect(state.removeEpisodeProgress).not.toHaveBeenCalled()
    expect(state.clearProgress).not.toHaveBeenCalled()
  })

  test('validates progress payloads at the action boundary', async () => {
    await expect(saveProgress({ malId: 1 } as never)).rejects.toThrow('Invalid progress items')
    await expect(removeProgress(['21'] as never)).rejects.toThrow('Invalid progress id')
    await expect(removeEpisodeProgress([{ malId: 21, episodeNumber: 0 }])).rejects.toThrow('Invalid progress episode')
    expect(state.saveProgress).not.toHaveBeenCalled()
    expect(state.removeProgress).not.toHaveBeenCalled()
    expect(state.removeEpisodeProgress).not.toHaveBeenCalled()
  })

  test('delegates validated saves, removals and clears for the session user', async () => {
    await saveProgress([item])
    expect(state.saveProgress).toHaveBeenCalledWith('user-1', [{ ...item, latestEpisode: null }])

    await removeProgress([21, 21, 7])
    expect(state.removeProgress).toHaveBeenCalledWith('user-1', [21, 7])

    await removeEpisodeProgress([
      { malId: 21, episodeNumber: 3 },
      { malId: 21, episodeNumber: 3 },
    ])
    expect(state.removeEpisodeProgress).toHaveBeenCalledWith('user-1', [{ malId: 21, episodeNumber: 3 }])

    await clearProgress()
    expect(state.clearProgress).toHaveBeenCalledWith('user-1')
  })
})
