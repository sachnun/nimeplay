import { afterEach, describe, expect, vi, test } from 'vitest'
import {
  CENTER_HIT_PX,
  CONTROLS_IDLE_MS,
  attachNativeSource,
  clearAnyTimer,
  controlsIdleMs,
  getSwipeDirection,
  getZone,
  isHiddenSeekBarActive,
  isInCenterHitbox,
  isInteractiveTarget,
  lockPlayerOrientation,
  shouldSkipSegment,
} from '@/player/interaction'

function box(left: number, width: number, height = 100, top = 0) {
  return { left, width, height, top }
}

function element(options: { box?: ReturnType<typeof box>; tagName?: string; closest?: unknown }): HTMLElement {
  return {
    tagName: options.tagName ?? 'DIV',
    getBoundingClientRect: () => options.box ?? box(0, 100),
    closest: () => options.closest ?? null,
  } as unknown as HTMLElement
}

afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as { screen?: unknown }).screen
})

describe('shouldSkipSegment', () => {
  const segment = { interval: { startTime: 10, endTime: 20 } }

  test('skips inside the interval with a one second tail', () => {
    expect(shouldSkipSegment(segment, 10)).toBe(true)
    expect(shouldSkipSegment(segment, 15)).toBe(true)
    expect(shouldSkipSegment(segment, 18.9)).toBe(true)
  })

  test('does not skip outside the interval', () => {
    expect(shouldSkipSegment(segment, 9.9)).toBe(false)
    expect(shouldSkipSegment(segment, 19)).toBe(false)
    expect(shouldSkipSegment(segment, 25)).toBe(false)
  })
})

describe('isInteractiveTarget', () => {
  test('treats form controls and clickable ancestors as interactive', () => {
    expect(isInteractiveTarget(element({ tagName: 'INPUT' }))).toBe(true)
    expect(isInteractiveTarget(element({ tagName: 'TEXTAREA' }))).toBe(true)
    expect(isInteractiveTarget(element({ tagName: 'SELECT' }))).toBe(true)
    expect(isInteractiveTarget(element({ closest: {} }))).toBe(true)
    expect(isInteractiveTarget({ tagName: 'DIV', isContentEditable: true } as unknown as HTMLElement)).toBe(true)
  })

  test('ignores plain elements and null', () => {
    expect(isInteractiveTarget(null)).toBe(false)
    expect(isInteractiveTarget(element({}))).toBe(false)
  })
})

describe('isHiddenSeekBarActive', () => {
  test('shows after a seek gesture while controls are hidden', () => {
    expect(isHiddenSeekBarActive(false, true, false)).toBe(true)
    expect(isHiddenSeekBarActive(false, false, false)).toBe(false)
    expect(isHiddenSeekBarActive(true, true, false)).toBe(false)
  })

  test('stays active while dragging even when controls become visible', () => {
    expect(isHiddenSeekBarActive(true, false, true)).toBe(true)
    expect(isHiddenSeekBarActive(false, false, true)).toBe(true)
  })
})

describe('getZone', () => {
  test('splits the element into left, center, and right bands', () => {
    const el = element({ box: box(0, 100) })
    expect(getZone(10, el)).toBe('left')
    expect(getZone(50, el)).toBe('center')
    expect(getZone(90, el)).toBe('right')
  })

  test('falls back to center for a collapsed element', () => {
    expect(getZone(10, element({ box: box(0, 0) }))).toBe('center')
  })
})

describe('isInCenterHitbox', () => {
  test('accepts the center square and rejects the outside', () => {
    const el = element({ box: box(0, 200, 200) })
    expect(isInCenterHitbox(100, 100, el)).toBe(true)
    expect(isInCenterHitbox(100 + CENTER_HIT_PX / 2, 100, el)).toBe(true)
    expect(isInCenterHitbox(100 + CENTER_HIT_PX / 2 + 1, 100, el)).toBe(false)
  })

  test('rejects a collapsed element', () => {
    expect(isInCenterHitbox(0, 0, element({ box: box(0, 0) }))).toBe(false)
  })
})

describe('attachNativeSource', () => {
  test('assigns the source, reloads the element and registers a one shot error listener', () => {
    const listeners: string[] = []
    let loads = 0
    const video = {
      src: '',
      addEventListener: (type: string) => listeners.push(type),
      load: () => {
        loads += 1
      },
    } as unknown as HTMLVideoElement

    attachNativeSource(video, 'https://cdn.test/v.mp4', () => {})

    expect(video.src).toBe('https://cdn.test/v.mp4')
    expect(listeners).toEqual(['error'])
    expect(loads).toBe(1)
  })
})

describe('clearAnyTimer', () => {
  test('cancels a pending timeout and tolerates null', () => {
    vi.useFakeTimers()
    let fired = 0
    const timer = setTimeout(() => fired++, 100)
    clearAnyTimer(timer)
    vi.advanceTimersByTime(1000)
    expect(fired).toBe(0)
    expect(() => clearAnyTimer(null)).not.toThrow()
  })
})

describe('getSwipeDirection', () => {
  test('detects the dominant axis past the threshold', () => {
    expect(getSwipeDirection(10, -60)).toBe('up')
    expect(getSwipeDirection(-10, 60)).toBe('down')
    expect(getSwipeDirection(-70, 15)).toBe('left')
    expect(getSwipeDirection(70, -15)).toBe('right')
  })

  test('ignores short or equally diagonal drags', () => {
    expect(getSwipeDirection(20, -20)).toBeNull()
    expect(getSwipeDirection(0, 40)).toBeNull()
    expect(getSwipeDirection(0, 40, 20)).toBe('down')
  })
})

describe('controlsIdleMs', () => {
  test('uses the desktop timeout without a coarse pointer', () => {
    expect(controlsIdleMs()).toBe(CONTROLS_IDLE_MS)
  })
})

describe('lockPlayerOrientation', () => {
  test('locks and unlocks the screen orientation', async () => {
    const calls: string[] = []
    ;(globalThis as { screen?: unknown }).screen = {
      orientation: {
        lock: async (value: string) => {
          calls.push(value)
        },
        unlock: () => {
          calls.push('unlock')
        },
      },
    }

    await lockPlayerOrientation('landscape')
    await lockPlayerOrientation('portrait')

    expect(calls).toEqual(['landscape', 'unlock'])
  })

  test('swallows orientation failures', async () => {
    ;(globalThis as { screen?: unknown }).screen = {
      orientation: {
        lock: async () => {
          throw new Error('unsupported')
        },
        unlock: () => {},
      },
    }

    await expect(lockPlayerOrientation('landscape')).resolves.toBeUndefined()
  })
})
