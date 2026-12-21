import { describe, expect, test, vi } from 'vitest'
import {
  notifyProgress,
  notifyRemoteProgress,
  subscribeProgressChanges,
  subscribeRemoteProgress,
} from '@/shared/progress-storage/events'

describe('progress event listeners', () => {
  test('notifies progress listeners until unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeProgressChanges(listener)
    const change = { type: 'clear' } as const

    notifyProgress(change)
    expect(listener).toHaveBeenCalledWith(change)

    unsubscribe()
    notifyProgress({ type: 'remove', malId: 1 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  test('notifies remote progress listeners until unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeRemoteProgress(listener)

    notifyRemoteProgress()
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    notifyRemoteProgress()
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
