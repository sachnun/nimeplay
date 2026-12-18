import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { WatchProgress } from '@/shared/types/player'
import { PROGRESS_FLUSH_DELAY_MS } from '@/shared/progress'

const state = vi.hoisted(() => ({
  readProgress: vi.fn(),
  readAnimeProgress: vi.fn(),
  saveProgress: vi.fn(),
  removeProgress: vi.fn(),
  removeEpisodeProgress: vi.fn(),
  clearProgress: vi.fn(),
  getAllProgress: vi.fn(),
  applyRemoteLatestProgress: vi.fn(),
  applyRemoteAnimeProgress: vi.fn(),
  subscribeProgressChanges: vi.fn(),
  clearAllProgress: vi.fn(),
}))

vi.mock('@/actions/progress', () => ({
  readProgress: state.readProgress,
  readAnimeProgress: state.readAnimeProgress,
  saveProgress: state.saveProgress,
  removeProgress: state.removeProgress,
  removeEpisodeProgress: state.removeEpisodeProgress,
  clearProgress: state.clearProgress,
}))
vi.mock('@/shared/storage', () => ({
  getAllProgress: state.getAllProgress,
  applyRemoteLatestProgress: state.applyRemoteLatestProgress,
  applyRemoteAnimeProgress: state.applyRemoteAnimeProgress,
  subscribeProgressChanges: state.subscribeProgressChanges,
  clearAllProgress: state.clearAllProgress,
  progressKey: (malId: number, episodeNumber: number) => `${malId}:${episodeNumber}`,
}))

const storage = new Map<string, string>()
vi.stubGlobal('window', {})
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storage.set(key, String(value))
  },
  removeItem: (key: string) => {
    storage.delete(key)
  },
})

const { clearProgressOwner, pullAnimeProgress, pullProgress, setProgressUser } = await import(
  '@/shared/progress-sync'
)

const localItem: WatchProgress = {
  malId: 21,
  episodeNumber: 3,
  currentTime: 120,
  duration: 1440,
  updatedAt: 1_700_000_000_123,
  latestEpisode: 12,
}

const remoteItem: WatchProgress = {
  malId: 7,
  episodeNumber: 1,
  currentTime: 30,
  duration: 1440,
  updatedAt: 1_700_000_000_456,
}

describe('progress sync', () => {
  beforeEach(async () => {
    await setProgressUser(null)
    vi.clearAllMocks()
    storage.clear()
    state.readProgress.mockResolvedValue({ status: 'unchanged', etag: 'W/"0-0"' })
    state.readAnimeProgress.mockResolvedValue({ status: 'unchanged', etag: 'W/"0-0"' })
    state.saveProgress.mockResolvedValue(undefined)
    state.removeProgress.mockResolvedValue(undefined)
    state.removeEpisodeProgress.mockResolvedValue(undefined)
    state.clearProgress.mockResolvedValue(undefined)
    state.getAllProgress.mockResolvedValue([])
    state.applyRemoteLatestProgress.mockResolvedValue(undefined)
    state.applyRemoteAnimeProgress.mockResolvedValue(undefined)
    state.subscribeProgressChanges.mockReturnValue(() => {})
    state.clearAllProgress.mockResolvedValue(undefined)
  })

  test('pushes local progress on first link and applies remote progress', async () => {
    state.getAllProgress.mockResolvedValue([localItem])
    state.readProgress.mockResolvedValue({ status: 'data', data: [remoteItem], etag: 'W/"2-1"' })

    await setProgressUser('user-1')

    expect(state.saveProgress).toHaveBeenCalledWith([localItem])
    expect(state.readProgress).toHaveBeenCalledWith(null)
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledWith([remoteItem], new Set(), new Set())
    expect(storage.get('nimeplay:progress-owner')).toBe('user-1')
  })

  test('pushes existing owner local progress when logging in again', async () => {
    storage.set('nimeplay:progress-owner', 'user-1')
    state.getAllProgress.mockResolvedValue([localItem])
    state.readProgress.mockResolvedValue({ status: 'data', data: [remoteItem], etag: 'W/"2-1"' })

    await setProgressUser('user-1')

    expect(state.getAllProgress).toHaveBeenCalled()
    expect(state.saveProgress).toHaveBeenCalledWith([localItem])
    expect(state.readProgress).toHaveBeenCalledWith(null)
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledWith([remoteItem], new Set(), new Set())
  })

  test('clears local progress owned by another user without uploading it', async () => {
    storage.set('nimeplay:progress-owner', 'user-1')
    state.getAllProgress.mockResolvedValue([localItem])
    state.readProgress.mockResolvedValue({ status: 'data', data: [remoteItem], etag: 'W/"2-1"' })

    await setProgressUser('user-2')

    expect(state.clearAllProgress).toHaveBeenCalled()
    expect(state.getAllProgress).not.toHaveBeenCalled()
    expect(state.saveProgress).not.toHaveBeenCalled()
    expect(state.readProgress).toHaveBeenCalledWith(null)
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledWith([remoteItem], new Set(), new Set())
    expect(storage.get('nimeplay:progress-owner')).toBe('user-2')
  })

  test('skips applying an unchanged remote snapshot', async () => {
    storage.set('nimeplay:progress-owner', 'user-1')
    state.readProgress
      .mockResolvedValueOnce({ status: 'data', data: [], etag: 'W/"1-1"' })
      .mockResolvedValueOnce({ status: 'unchanged', etag: 'W/"1-1"' })

    await setProgressUser('user-1')
    await pullProgress({ force: true })

    expect(state.readProgress).toHaveBeenNthCalledWith(1, null)
    expect(state.readProgress).toHaveBeenNthCalledWith(2, 'W/"1-1"')
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledTimes(1)
  })

  test('pulls progress per anime with a local etag', async () => {
    storage.set('nimeplay:progress-owner', 'user-1')
    state.readProgress.mockResolvedValue({ status: 'data', data: [], etag: 'W/"0-0"' })
    state.readAnimeProgress
      .mockResolvedValueOnce({ status: 'data', data: [remoteItem], etag: 'W/"1-1"' })
      .mockResolvedValueOnce({ status: 'unchanged', etag: 'W/"1-1"' })

    await setProgressUser('user-1')
    await pullAnimeProgress(7, { force: true })

    expect(state.readAnimeProgress).toHaveBeenNthCalledWith(1, 7, null)
    expect(state.applyRemoteAnimeProgress).toHaveBeenCalledWith(7, [remoteItem], new Set())

    await pullAnimeProgress(7, { force: true })

    expect(state.readAnimeProgress).toHaveBeenNthCalledWith(2, 7, 'W/"1-1"')
    expect(state.applyRemoteAnimeProgress).toHaveBeenCalledTimes(1)
  })

  test('clears the stored owner so logged-out progress syncs to the next login', () => {
    storage.set('nimeplay:progress-owner', 'user-1')

    clearProgressOwner()

    expect(storage.has('nimeplay:progress-owner')).toBe(false)
  })

  test('flushes local upserts, removals and clears through actions', async () => {
    storage.set('nimeplay:progress-owner', 'user-1')
    let listener: ((change: unknown) => void) | undefined
    state.subscribeProgressChanges.mockImplementation((callback: (change: unknown) => void) => {
      listener = callback
      return () => {}
    })

    await setProgressUser('user-1')
    vi.useFakeTimers()
    try {
      listener?.({ type: 'upsert', item: localItem })
      await vi.advanceTimersByTimeAsync(PROGRESS_FLUSH_DELAY_MS)
      expect(state.saveProgress).toHaveBeenCalledWith([localItem])

      listener?.({ type: 'remove', malId: localItem.malId })
      await vi.advanceTimersByTimeAsync(PROGRESS_FLUSH_DELAY_MS)
      expect(state.removeProgress).toHaveBeenCalledWith([localItem.malId])

      listener?.({ type: 'remove-episode', malId: localItem.malId, episodeNumber: localItem.episodeNumber })
      await vi.advanceTimersByTimeAsync(PROGRESS_FLUSH_DELAY_MS)
      expect(state.removeEpisodeProgress).toHaveBeenCalledWith([
        { malId: localItem.malId, episodeNumber: localItem.episodeNumber },
      ])

      listener?.({ type: 'clear' })
      await vi.advanceTimersByTimeAsync(PROGRESS_FLUSH_DELAY_MS)
      expect(state.clearProgress).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
