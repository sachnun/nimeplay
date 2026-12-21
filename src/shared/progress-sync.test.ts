import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { WatchProgress } from '@/shared/types/player'

const state = vi.hoisted(() => ({
  readProgress: vi.fn(),
  readAnimeProgress: vi.fn(),
  saveProgress: vi.fn(),
  removeProgress: vi.fn(),
  removeEpisodeProgress: vi.fn(),
  clearProgress: vi.fn(),
  applyRemoteLatestProgress: vi.fn(),
  applyRemoteAnimeProgress: vi.fn(),
  clearLocalProgress: vi.fn(),
  getAllProgress: vi.fn(),
  setProgressMode: vi.fn(),
}))

vi.mock('@/actions/progress', () => ({
  readProgress: state.readProgress,
  readAnimeProgress: state.readAnimeProgress,
  saveProgress: state.saveProgress,
  removeProgress: state.removeProgress,
  removeEpisodeProgress: state.removeEpisodeProgress,
  clearProgress: state.clearProgress,
}))
vi.mock('@/shared/progress-storage', () => ({
  applyRemoteLatestProgress: state.applyRemoteLatestProgress,
  applyRemoteAnimeProgress: state.applyRemoteAnimeProgress,
  clearLocalProgress: state.clearLocalProgress,
  getAllProgress: state.getAllProgress,
  setProgressMode: state.setProgressMode,
}))

vi.stubGlobal('window', {})

const { primeProgress, pullAnimeProgress, pullProgress, setProgressUser } = await import('@/shared/progress-sync')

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
    state.readProgress.mockResolvedValue({ status: 'unchanged', etag: 'W/"0-0"' })
    state.readAnimeProgress.mockResolvedValue({ status: 'unchanged', etag: 'W/"0-0"' })
    state.applyRemoteLatestProgress.mockReturnValue(undefined)
    state.applyRemoteAnimeProgress.mockReturnValue(undefined)
    state.clearLocalProgress.mockResolvedValue(undefined)
    state.getAllProgress.mockResolvedValue([])
  })

  test('uploads local progress before switching to the database', async () => {
    state.getAllProgress.mockResolvedValueOnce([remoteItem])

    await setProgressUser('user-1')

    expect(state.saveProgress).toHaveBeenCalledWith([remoteItem])
    expect(state.clearLocalProgress).toHaveBeenCalledTimes(1)
    expect(state.saveProgress.mock.invocationCallOrder[0]).toBeLessThan(
      state.clearLocalProgress.mock.invocationCallOrder[0],
    )
  })

  test('clears local progress on login and loads progress from the database', async () => {
    state.readProgress.mockResolvedValue({ status: 'data', data: [remoteItem], etag: 'W/"1-1"' })

    await setProgressUser('user-1')

    expect(state.clearLocalProgress).toHaveBeenCalledTimes(1)
    expect(state.setProgressMode).toHaveBeenCalledWith({
      saveProgress: state.saveProgress,
      removeProgress: state.removeProgress,
      removeEpisodeProgress: state.removeEpisodeProgress,
      clearProgress: state.clearProgress,
    })
    expect(state.readProgress).toHaveBeenCalledWith(null)
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledWith([remoteItem])
    expect(state.clearLocalProgress.mock.invocationCallOrder[0]).toBeLessThan(
      state.setProgressMode.mock.invocationCallOrder[0],
    )
  })

  test('clears local progress again when switching accounts', async () => {
    state.readProgress
      .mockResolvedValueOnce({ status: 'data', data: [remoteItem], etag: 'W/"1-1"' })
      .mockResolvedValueOnce({ status: 'data', data: [], etag: 'W/"0-0"' })

    await setProgressUser('user-1')
    await setProgressUser('user-2')

    expect(state.clearLocalProgress).toHaveBeenCalledTimes(2)
    expect(state.setProgressMode).toHaveBeenLastCalledWith({
      saveProgress: state.saveProgress,
      removeProgress: state.removeProgress,
      removeEpisodeProgress: state.removeEpisodeProgress,
      clearProgress: state.clearProgress,
    })
    expect(state.readProgress).toHaveBeenLastCalledWith(null)
  })

  test('does not clear local progress on logout', async () => {
    await setProgressUser('user-1')
    vi.clearAllMocks()

    await setProgressUser(null)

    expect(state.clearLocalProgress).not.toHaveBeenCalled()
    expect(state.setProgressMode).toHaveBeenCalledWith(null)
  })

  test('skips applying an unchanged remote snapshot', async () => {
    state.readProgress
      .mockResolvedValueOnce({ status: 'data', data: [], etag: 'W/"1-1"' })
      .mockResolvedValueOnce({ status: 'unchanged', etag: 'W/"1-1"' })

    await setProgressUser('user-1')
    await pullProgress({ force: true })

    expect(state.readProgress).toHaveBeenNthCalledWith(1, null)
    expect(state.readProgress).toHaveBeenNthCalledWith(2, 'W/"1-1"')
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledTimes(1)
  })

  test('applies a server progress seed without fetching', async () => {
    await setProgressUser('user-1')
    vi.clearAllMocks()

    primeProgress({ userId: 'user-1', items: [remoteItem], etag: 'W/"1-1"' })
    await pullProgress({ force: true })

    expect(state.readProgress).not.toHaveBeenCalled()
    expect(state.applyRemoteLatestProgress).toHaveBeenCalledWith([remoteItem])
  })

  test('applies a server anime seed without fetching', async () => {
    await setProgressUser('user-1')
    vi.clearAllMocks()

    primeProgress({ userId: 'user-1', items: [remoteItem], etag: 'W/"1-1"', malId: 7 })
    await pullAnimeProgress(7, { force: true })

    expect(state.readAnimeProgress).not.toHaveBeenCalled()
    expect(state.applyRemoteAnimeProgress).toHaveBeenCalledWith(7, [remoteItem])
  })

  test('pulls progress per anime with a local etag', async () => {
    state.readProgress.mockResolvedValue({ status: 'data', data: [], etag: 'W/"0-0"' })
    state.readAnimeProgress
      .mockResolvedValueOnce({ status: 'data', data: [remoteItem], etag: 'W/"1-1"' })
      .mockResolvedValueOnce({ status: 'unchanged', etag: 'W/"1-1"' })

    await setProgressUser('user-1')
    await pullAnimeProgress(7, { force: true })

    expect(state.readAnimeProgress).toHaveBeenNthCalledWith(1, 7, null)
    expect(state.applyRemoteAnimeProgress).toHaveBeenCalledWith(7, [remoteItem])

    await pullAnimeProgress(7, { force: true })

    expect(state.readAnimeProgress).toHaveBeenNthCalledWith(2, 7, 'W/"1-1"')
    expect(state.applyRemoteAnimeProgress).toHaveBeenCalledTimes(1)
  })
})
