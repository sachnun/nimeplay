import { describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({ readProgress: vi.fn() }))

vi.mock('@/actions/progress', () => ({
  clearProgress: vi.fn(async () => {}),
  readProgress: state.readProgress,
  readAnimeProgress: vi.fn(async () => ({ status: 'unchanged', etag: '' })),
  removeProgress: vi.fn(async () => {}),
  removeEpisodeProgress: vi.fn(async () => {}),
  saveProgress: vi.fn(async () => {}),
}))

import { getProgressMapSnapshot, syncProgressMap } from '@/shared/progress-map'
import { setProgressUser } from '@/shared/progress-sync'

const fallback = [
  { malId: 1, episodeNumber: 2, currentTime: 30, duration: 100, updatedAt: 1 },
  { malId: 7, episodeNumber: 1, currentTime: 5, duration: 200, updatedAt: 2, latestEpisode: 12 },
]

describe('syncProgressMap', () => {
  test('keeps existing entries when the remote pull fails', async () => {
    vi.stubGlobal('window', {})
    state.readProgress.mockResolvedValue({ status: 'unchanged', etag: 'W/"0-0"' })
    await setProgressUser('user-1')
    await syncProgressMap(fallback)
    expect(getProgressMapSnapshot().size).toBe(2)

    state.readProgress.mockRejectedValueOnce(new Error('offline'))
    await syncProgressMap(undefined, { force: true })

    expect(getProgressMapSnapshot().size).toBe(2)
    expect(getProgressMapSnapshot().get(7)?.latestEpisode).toBe(12)
  })
})
