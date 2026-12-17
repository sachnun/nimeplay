import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { SkipTime } from '@/shared/types/player'

const fetchSkipTimesAction = vi.hoisted(() => vi.fn())

vi.mock('@/actions/player', () => ({ fetchSkipTimes: fetchSkipTimesAction }))

const { fetchSkipTimes } = await import('@/player/skip')

const opening: SkipTime = {
  interval: { startTime: 0, endTime: 90 },
  skipType: 'op',
  skipId: 'op-1',
  episodeLength: 1440,
}

describe('player skip wrapper', () => {
  beforeEach(() => {
    fetchSkipTimesAction.mockReset()
  })

  test('delegates skip time requests to the player action', async () => {
    fetchSkipTimesAction.mockResolvedValue([opening])

    await expect(fetchSkipTimes(21, 3, 1440)).resolves.toEqual([opening])
    expect(fetchSkipTimesAction).toHaveBeenCalledWith(21, 3, 1440)
  })

  test('fails open when the action rejects', async () => {
    fetchSkipTimesAction.mockRejectedValue(new Error('offline'))

    await expect(fetchSkipTimes(21, 3, 1440)).resolves.toEqual([])
  })
})
