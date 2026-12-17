import { afterEach, describe, expect, test, vi } from 'vitest'
import { LongPressDetector } from '@/shared/long-press'

function setup(duration = 2_000) {
  let triggered = 0
  const detector = new LongPressDetector({
    duration,
    onTrigger: () => {
      triggered += 1
    },
  })
  return { detector, triggered: () => triggered }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('LongPressDetector', () => {
  test('triggers after the hold duration', () => {
    vi.useFakeTimers()
    const { detector, triggered } = setup()

    detector.start(10, 10)
    vi.advanceTimersByTime(1_999)
    expect(triggered()).toBe(0)

    vi.advanceTimersByTime(1)
    expect(triggered()).toBe(1)
  })

  test('does not trigger when released early', () => {
    vi.useFakeTimers()
    const { detector, triggered } = setup()

    detector.start(10, 10)
    vi.advanceTimersByTime(1_000)
    detector.release()
    vi.advanceTimersByTime(2_000)

    expect(triggered()).toBe(0)
  })

  test('does not trigger when the pointer moves too far', () => {
    vi.useFakeTimers()
    const { detector, triggered } = setup()

    detector.start(10, 10)
    detector.move(20, 10)
    detector.move(30, 10)
    vi.advanceTimersByTime(2_000)

    expect(triggered()).toBe(0)
  })

  test('suppresses the click after a long press once', () => {
    vi.useFakeTimers()
    const { detector } = setup()

    detector.start(10, 10)
    vi.advanceTimersByTime(2_000)

    expect(detector.consumeClick()).toBe(true)
    expect(detector.consumeClick()).toBe(false)

    detector.start(10, 10)
    expect(detector.consumeClick()).toBe(false)
  })

  test('uses the latest trigger callback', () => {
    vi.useFakeTimers()
    const { detector } = setup()
    let latest = 0

    detector.setTrigger(() => {
      latest += 1
    })
    detector.start(10, 10)
    vi.advanceTimersByTime(2_000)

    expect(latest).toBe(1)
  })

  test('clears a pending timer on dispose', () => {
    vi.useFakeTimers()
    const { detector, triggered } = setup()

    detector.start(10, 10)
    detector.dispose()
    vi.advanceTimersByTime(2_000)

    expect(triggered()).toBe(0)
  })
})
