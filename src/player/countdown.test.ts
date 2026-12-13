import { afterEach, describe, expect, vi, test } from 'vitest'
import { AutoNextCountdown, type CountdownHost } from '@/player/countdown'

function setup(overrides: Partial<{ fullscreen: boolean; hasNext: boolean; goNext: () => void }> = {}) {
  const calls = { goNext: 0, emits: 0 }
  const options = {
    fullscreen: true,
    hasNext: true,
    goNext: () => {
      calls.goNext += 1
    },
    ...overrides,
  }
  const host: CountdownHost = {
    isFullscreen: () => options.fullscreen,
    hasNext: () => options.hasNext,
    goNext: options.goNext,
    emit: () => {
      calls.emits += 1
    },
  }
  return { calls, options, countdown: new AutoNextCountdown(host) }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('AutoNextCountdown', () => {
  test('starts at five and counts down every second', () => {
    vi.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()

    expect(countdown.countdown).toBe(5)
    expect(calls.emits).toBe(1)

    vi.advanceTimersByTime(1000)
    expect(countdown.countdown).toBe(4)
    vi.advanceTimersByTime(3000)
    expect(countdown.countdown).toBe(1)
  })

  test('goes to the next episode at zero and stops when cancelled', () => {
    vi.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()

    vi.advanceTimersByTime(5000)
    expect(calls.goNext).toBe(1)
    expect(countdown.countdown).toBe(1)
  })

  test('cancels when fullscreen is left', () => {
    vi.useFakeTimers()
    const { countdown, calls } = setup({ fullscreen: false })
    countdown.start()
    vi.advanceTimersByTime(1000)

    expect(countdown.countdown).toBeNull()
    expect(calls.goNext).toBe(0)
  })

  test('cancel clears the timer and countdown', () => {
    vi.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()
    countdown.cancel()

    vi.advanceTimersByTime(10_000)
    expect(countdown.countdown).toBeNull()
    expect(calls.goNext).toBe(0)
  })
})
