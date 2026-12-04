import { afterEach, describe, expect, jest, test } from 'bun:test'
import { AutoNextCountdown, type CountdownHost } from './countdown'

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
  jest.useRealTimers()
})

describe('AutoNextCountdown', () => {
  test('starts at five and counts down every second', () => {
    jest.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()

    expect(countdown.countdown).toBe(5)
    expect(calls.emits).toBe(1)

    jest.advanceTimersByTime(1000)
    expect(countdown.countdown).toBe(4)
    jest.advanceTimersByTime(3000)
    expect(countdown.countdown).toBe(1)
  })

  test('goes to the next episode at zero and stops when cancelled', () => {
    jest.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()

    jest.advanceTimersByTime(5000)
    expect(calls.goNext).toBe(1)
    expect(countdown.countdown).toBe(1)
  })

  test('cancels when fullscreen is left', () => {
    jest.useFakeTimers()
    const { countdown, calls } = setup({ fullscreen: false })
    countdown.start()
    jest.advanceTimersByTime(1000)

    expect(countdown.countdown).toBeNull()
    expect(calls.goNext).toBe(0)
  })

  test('cancel clears the timer and countdown', () => {
    jest.useFakeTimers()
    const { countdown, calls } = setup()
    countdown.start()
    countdown.cancel()

    jest.advanceTimersByTime(10_000)
    expect(countdown.countdown).toBeNull()
    expect(calls.goNext).toBe(0)
  })
})
