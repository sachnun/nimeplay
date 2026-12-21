import { beforeEach, describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  getEpisodeInfo: vi.fn(),
  getEpisodeStream: vi.fn(),
  fetchSkipTimes: vi.fn(),
}))

vi.mock('@/modules/episodes/player', () => ({
  getEpisodeInfo: state.getEpisodeInfo,
  getEpisodeStream: state.getEpisodeStream,
}))
vi.mock('@/modules/episodes/skip', () => ({ fetchSkipTimes: state.fetchSkipTimes }))

const { fetchEpisodeInfo, fetchEpisodeStream, fetchSkipTimes } = await import('@/actions/player')

describe('player actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.getEpisodeInfo.mockResolvedValue(null)
    state.getEpisodeStream.mockResolvedValue(null)
    state.fetchSkipTimes.mockResolvedValue([])
  })

  test('loads episode info and validates ids', async () => {
    await expect(fetchEpisodeInfo(21, 0)).resolves.toBeNull()
    expect(state.getEpisodeInfo).toHaveBeenCalledWith(21, 0)

    await expect(fetchEpisodeInfo(0, 1)).rejects.toThrow('Invalid episode request')
    await expect(fetchEpisodeInfo(21, -1)).rejects.toThrow('Invalid episode request')
  })

  test('loads a trimmed episode stream quality', async () => {
    await expect(fetchEpisodeStream(21, 3, ' 720p ')).resolves.toBeNull()
    expect(state.getEpisodeStream).toHaveBeenCalledWith(21, 3, '720p', { forceMirror: false })

    await fetchEpisodeStream(21, 3)
    expect(state.getEpisodeStream).toHaveBeenLastCalledWith(21, 3, '', { forceMirror: false })

    await fetchEpisodeStream(21, 3, '720p', true)
    expect(state.getEpisodeStream).toHaveBeenLastCalledWith(21, 3, '720p', { forceMirror: true })

    await expect(fetchEpisodeStream(21, 3.5)).rejects.toThrow('Invalid stream request')
  })

  test('fails open for skip times and validates their input', async () => {
    await fetchSkipTimes(21, 3, 1440.5)
    expect(state.fetchSkipTimes).toHaveBeenCalledWith(21, 3, 1440.5)

    state.fetchSkipTimes.mockRejectedValueOnce(new Error('offline'))
    await expect(fetchSkipTimes(21, 3, 1440)).resolves.toEqual([])

    state.fetchSkipTimes.mockClear()
    await expect(fetchSkipTimes(21, 0, 1440)).resolves.toEqual([])
    await expect(fetchSkipTimes(21, 3, 0)).resolves.toEqual([])
    expect(state.fetchSkipTimes).not.toHaveBeenCalled()
  })
})
