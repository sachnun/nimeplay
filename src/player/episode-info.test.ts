import { describe, expect, it, vi } from 'vitest'
import { fetchEpisodeInfoWithRetry } from '@/player/episode-info'
import type { EpisodeInfo } from '@/shared/types/player'

const info: EpisodeInfo = {
  anime: { malId: 1, title: 'Anime', thumbnail: '' },
  episodeNumber: 1,
  episode: { title: 'Episode 1', qualities: ['720p'] },
  episodes: [1],
}

describe('fetchEpisodeInfoWithRetry', () => {
  it('returns the first successful response without sleeping', async () => {
    const fetchInfo = vi.fn(async () => info)
    const sleep = vi.fn(async () => {})

    await expect(fetchEpisodeInfoWithRetry(fetchInfo, { sleep })).resolves.toEqual(info)
    expect(fetchInfo).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('retries after an empty response', async () => {
    const fetchInfo = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(info)
    const sleep = vi.fn(async () => {})

    await expect(fetchEpisodeInfoWithRetry(fetchInfo, { sleep })).resolves.toEqual(info)
    expect(fetchInfo).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledWith(1200)
  })

  it('retries after a rejection', async () => {
    const fetchInfo = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(info)

    await expect(fetchEpisodeInfoWithRetry(fetchInfo, { sleep: async () => {} })).resolves.toEqual(info)
  })

  it('gives up after the attempt budget', async () => {
    const fetchInfo = vi.fn(async () => null)
    const sleep = vi.fn(async () => {})

    await expect(fetchEpisodeInfoWithRetry(fetchInfo, { attempts: 3, sleep })).resolves.toBeNull()
    expect(fetchInfo).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenCalledTimes(2)
  })
})
