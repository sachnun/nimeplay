import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
import { afterEach, beforeEach, describe, expect, vi, test } from 'vitest'
import type { ControlsAutoHide } from '@/player/controls'
import { GestureController, SEEK_FIRST_STEP, SEEK_SPAM_STEP, SPEED_BOOST_RATE, type GestureHost } from '@/player/gestures'

interface FakeVideo {
  currentTime: number
  duration: number
  paused: boolean
  playbackRate: number
  volume: number
  muted: boolean
}

function mediaElement(): HTMLElement {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    setPointerCapture: () => {},
  } as unknown as HTMLElement
}

function touchStart(x: number, y: number, el: HTMLElement = mediaElement()): ReactTouchEvent<HTMLElement> {
  return {
    touches: [{ clientX: x, clientY: y }],
    currentTarget: el,
    cancelable: true,
    preventDefault: () => {},
  } as unknown as ReactTouchEvent<HTMLElement>
}

function touchMove(x: number, y: number): ReactTouchEvent<HTMLElement> {
  return {
    touches: [{ clientX: x, clientY: y }],
    currentTarget: mediaElement(),
    cancelable: true,
    preventDefault: () => {},
  } as unknown as ReactTouchEvent<HTMLElement>
}

function touchEnd(x?: number, y?: number): ReactTouchEvent<HTMLElement> {
  return {
    touches: [],
    changedTouches: x === undefined || y === undefined ? [] : [{ clientX: x, clientY: y }],
    currentTarget: mediaElement(),
    cancelable: true,
    preventDefault: () => {},
  } as unknown as ReactTouchEvent<HTMLElement>
}

function pointerDown(x: number, y: number): ReactPointerEvent<HTMLElement> {
  return {
    pointerType: 'mouse',
    button: 0,
    pointerId: 1,
    clientX: x,
    clientY: y,
    currentTarget: mediaElement(),
    preventDefault: () => {},
  } as unknown as ReactPointerEvent<HTMLElement>
}

function pointerUp(x: number, y: number): ReactPointerEvent<HTMLElement> {
  return {
    pointerType: 'mouse',
    pointerId: 1,
    clientX: x,
    clientY: y,
    currentTarget: mediaElement(),
    preventDefault: () => {},
  } as unknown as ReactPointerEvent<HTMLElement>
}

function setup() {
  const video: FakeVideo = {
    currentTime: 10,
    duration: 100,
    paused: false,
    playbackRate: 1,
    volume: 0.5,
    muted: false,
  }
  const logical = { time: 10 }
  const controls = {
    showControls: true,
    showEpisodes: false,
    visible: true,
    showPaused: vi.fn(),
    resetIdle: vi.fn(),
    hideNow: vi.fn(),
    toggle: vi.fn(),
    toggleEpisodes: vi.fn(),
    clearIdle: vi.fn(),
  }
  const calls = {
    emits: 0,
    togglePlay: 0,
    seekTo: [] as number[],
    seekRelative: [] as number[],
    fullscreen: 0,
    exitFullscreen: 0,
    buffers: [] as number[],
  }
  const state = { isFullscreen: false }
  const host: GestureHost = {
    video: () => video as unknown as HTMLVideoElement,
    duration: () => 100,
    currentTime: () => logical.time,
    setCurrentTime: value => {
      logical.time = value
    },
    emit: () => {
      calls.emits += 1
    },
    controls: controls as unknown as ControlsAutoHide,
    setMaxBufferLength: length => {
      calls.buffers.push(length)
    },
    togglePlay: () => {
      calls.togglePlay += 1
    },
    seekTo: time => {
      calls.seekTo.push(time)
    },
    seekRelative: delta => {
      calls.seekRelative.push(delta)
    },
    toggleFullscreen: async () => {
      calls.fullscreen += 1
      state.isFullscreen = true
    },
    exitFullscreen: async () => {
      calls.exitFullscreen += 1
      state.isFullscreen = false
    },
    isFullscreen: () => state.isFullscreen,
  }
  return { calls, controls, gestures: new GestureController(host), logical, state, video }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1000)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GestureController volume', () => {
  test('clamps and applies volume changes with a transient indicator', () => {
    const { calls, gestures, video } = setup()

    gestures.changeVolume(1.5)
    expect(video.volume).toBe(1)
    expect(gestures.volume).toBe(1)
    expect(gestures.isMuted).toBe(false)
    expect(gestures.volumeIndicator).toEqual({ volume: 1, isMuted: false })
    expect(calls.emits).toBeGreaterThan(0)

    vi.advanceTimersByTime(1000)
    expect(gestures.volumeIndicator).toBeNull()
  })

  test('toggles mute on the video element', () => {
    const { gestures, video } = setup()
    gestures.toggleMute()
    expect(video.muted).toBe(true)
    expect(gestures.volumeIndicator?.isMuted).toBe(true)
  })

  test('syncs volume state from the video element', () => {
    const { gestures, video } = setup()
    video.volume = 0.25
    video.muted = true
    gestures.syncVolume(video as unknown as HTMLVideoElement)
    expect(gestures.volume).toBe(0.25)
    expect(gestures.isMuted).toBe(true)
  })
})

describe('GestureController seeking', () => {
  test('clamps preview and commit times to the duration', () => {
    const { calls, controls, gestures, logical, video } = setup()

    gestures.onSeekStart()
    expect(gestures.isSeeking).toBe(true)
    expect(controls.showPaused).toHaveBeenCalled()

    gestures.onSeekPreview(150)
    expect(logical.time).toBe(100)
    vi.advanceTimersByTime(350)
    expect(video.currentTime).toBe(100)

    gestures.onSeekCommit(90)
    expect(calls.seekTo).toEqual([90])
    expect(gestures.isSeeking).toBe(false)
    expect(controls.resetIdle).toHaveBeenCalled()
  })

  test('accumulates seek feedback seconds and clears it', () => {
    const { gestures } = setup()

    gestures.showSeekFeedback('left', 5)
    gestures.showSeekFeedback('left', 5)
    expect(gestures.seekIndicator).toEqual({ side: 'left', seconds: 10 })
    expect(gestures.seekIndicatorKey).toBe(2)

    vi.advanceTimersByTime(800)
    expect(gestures.seekIndicator).toBeNull()
  })
})

describe('GestureController taps and long press', () => {
  test('toggles playback on a single center tap when controls are visible', () => {
    const { calls, gestures } = setup()
    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchEnd(touchEnd())

    vi.advanceTimersByTime(300)
    expect(calls.togglePlay).toBe(1)
  })

  test('shows controls on a single center tap when they are hidden', () => {
    const { controls, gestures } = setup()
    controls.visible = false
    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchEnd(touchEnd())

    vi.advanceTimersByTime(300)
    expect(controls.toggle).toHaveBeenCalled()
  })

  test('enters fullscreen on a center double tap', () => {
    const { calls, controls, gestures } = setup()

    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchEnd(touchEnd())
    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchEnd(touchEnd())

    vi.advanceTimersByTime(300)
    expect(calls.fullscreen).toBe(1)
    expect(controls.toggle).not.toHaveBeenCalled()
  })

  test('enters fullscreen on a center button double tap', () => {
    const { calls, controls, gestures } = setup()

    gestures.handleCenterButtonTap()
    gestures.handleCenterButtonTap()

    vi.advanceTimersByTime(300)
    expect(calls.fullscreen).toBe(1)
    expect(calls.togglePlay).toBe(0)
    expect(controls.toggle).not.toHaveBeenCalled()
  })

  test('toggles playback on a single center button tap', () => {
    const { calls, gestures } = setup()

    gestures.handleCenterButtonTap()
    expect(calls.togglePlay).toBe(0)

    vi.advanceTimersByTime(300)
    expect(calls.togglePlay).toBe(1)
    expect(calls.fullscreen).toBe(0)
  })

  test('pairs a center button tap with a center overlay tap', () => {
    const { calls, gestures } = setup()

    gestures.handleCenterButtonTap()
    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchEnd(touchEnd())

    vi.advanceTimersByTime(300)
    expect(calls.fullscreen).toBe(1)
    expect(calls.togglePlay).toBe(0)
  })

  test('seeks backwards on a left double tap', () => {
    const { calls, gestures } = setup()

    gestures.handleVideoTouchStart(touchStart(10, 50))
    gestures.handleVideoTouchEnd(touchEnd())
    gestures.handleVideoTouchStart(touchStart(10, 50))
    gestures.handleVideoTouchEnd(touchEnd())

    expect(calls.seekRelative).toEqual([-SEEK_FIRST_STEP])
    expect(gestures.seekIndicator).toEqual({ side: 'left', seconds: SEEK_FIRST_STEP })
  })

  test('uses the spam step on repeated double taps', () => {
    const { calls, gestures } = setup()

    for (let tap = 0; tap < 4; tap++) {
      gestures.handleVideoTouchStart(touchStart(90, 50))
      gestures.handleVideoTouchEnd(touchEnd())
    }

    expect(calls.seekRelative).toEqual([SEEK_FIRST_STEP, SEEK_SPAM_STEP, SEEK_SPAM_STEP])
    expect(gestures.seekIndicator).toEqual({ side: 'right', seconds: SEEK_FIRST_STEP + SEEK_SPAM_STEP * 2 })
  })

  test('starts speed boost after holding the right zone', () => {
    const { calls, controls, gestures, video } = setup()

    gestures.handleVideoTouchStart(touchStart(90, 50))
    vi.advanceTimersByTime(400)

    expect(gestures.speedBoost).toBe(true)
    expect(video.playbackRate).toBe(SPEED_BOOST_RATE)
    expect(controls.hideNow).toHaveBeenCalled()
    expect(calls.buffers).toContain(120)

    gestures.handleVideoTouchEnd(touchEnd())
    expect(gestures.speedBoost).toBe(false)
    expect(video.playbackRate).toBe(1)
    expect(calls.buffers).toContain(60)

    vi.advanceTimersByTime(50)
    expect(gestures.wasLongPress).toBe(false)
  })

  test('does not start speed boost on a moved touch', () => {
    const { gestures } = setup()
    gestures.handleVideoTouchStart(touchStart(90, 50))
    gestures.handleVideoTouchMove(touchMove(90, 90))
    vi.advanceTimersByTime(400)

    expect(gestures.speedBoost).toBe(false)
  })

  test('enters fullscreen on an upward swipe', () => {
    const { calls, gestures, state } = setup()

    gestures.handleVideoTouchStart(touchStart(50, 80))
    gestures.handleVideoTouchMove(touchMove(52, 20))
    gestures.handleVideoTouchEnd(touchEnd(52, 20))

    expect(calls.fullscreen).toBe(1)
    expect(state.isFullscreen).toBe(true)
  })

  test('leaves fullscreen for portrait on a downward swipe', () => {
    const { calls, gestures, state } = setup()
    state.isFullscreen = true

    gestures.handleVideoTouchStart(touchStart(50, 20))
    gestures.handleVideoTouchMove(touchMove(50, 90))
    gestures.handleVideoTouchEnd(touchEnd(50, 90))

    expect(calls.exitFullscreen).toBe(1)
    expect(state.isFullscreen).toBe(false)
  })

  test('handles fullscreen swipes on the loading overlay', () => {
    const { calls, gestures, state } = setup()

    gestures.handleFullscreenSwipeStart(touchStart(50, 80))
    gestures.handleFullscreenSwipeMove(touchMove(50, 20))
    gestures.handleFullscreenSwipeEnd(touchEnd(50, 20))
    expect(calls.fullscreen).toBe(1)
    expect(state.isFullscreen).toBe(true)

    gestures.handleFullscreenSwipeStart(touchStart(50, 20))
    gestures.handleFullscreenSwipeMove(touchMove(50, 90))
    gestures.handleFullscreenSwipeEnd(touchEnd(50, 90))
    expect(calls.exitFullscreen).toBe(1)
    expect(state.isFullscreen).toBe(false)
  })

  test('ignores horizontal and short swipes on the loading overlay', () => {
    const { calls, gestures } = setup()

    gestures.handleFullscreenSwipeStart(touchStart(20, 50))
    gestures.handleFullscreenSwipeMove(touchMove(90, 55))
    gestures.handleFullscreenSwipeEnd(touchEnd(90, 55))
    gestures.handleFullscreenSwipeStart(touchStart(50, 50))
    gestures.handleFullscreenSwipeMove(touchMove(50, 80))
    gestures.handleFullscreenSwipeEnd(touchEnd(50, 80))

    expect(calls.fullscreen).toBe(0)
    expect(calls.exitFullscreen).toBe(0)
  })

  test('ignores short drags and taps after a swipe', () => {
    const { calls, controls, gestures } = setup()

    gestures.handleVideoTouchStart(touchStart(50, 50))
    gestures.handleVideoTouchMove(touchMove(50, 80))
    gestures.handleVideoTouchEnd(touchEnd(50, 80))

    vi.advanceTimersByTime(300)
    expect(calls.fullscreen).toBe(0)
    expect(calls.togglePlay).toBe(0)
    expect(controls.toggle).not.toHaveBeenCalled()
  })

  test('treats a mouse double click on the right band as a seek', () => {
    const { calls, gestures } = setup()
    gestures.handleVideoPointerDown(pointerDown(90, 50))
    gestures.handleVideoPointerUp(pointerUp(90, 50))
    gestures.handleVideoPointerDown(pointerDown(90, 50))
    gestures.handleVideoPointerUp(pointerUp(90, 50))
    expect(calls.seekRelative).toEqual([SEEK_FIRST_STEP])
  })

  test('clears speed boost and seeking state', () => {
    const { gestures } = setup()
    gestures.onSeekStart()
    gestures.handleVideoTouchStart(touchStart(90, 50))
    vi.advanceTimersByTime(400)

    gestures.clear()
    expect(gestures.isSeeking).toBe(false)
    expect(gestures.speedBoost).toBe(false)
    expect(gestures.wasLongPress).toBe(false)
  })
})
