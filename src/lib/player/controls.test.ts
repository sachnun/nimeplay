import { afterEach, describe, expect, jest, test } from 'bun:test'
import { ControlsVisibility, type ControlsHost } from './controls'

interface State {
  playing: boolean
  seeking: boolean
  boost: boolean
  paused: boolean | null
  emits: number
}

function setup(overrides: Partial<State> = {}) {
  const state: State = { playing: true, seeking: false, boost: false, paused: false, emits: 0, ...overrides }
  const host: ControlsHost = {
    isPlaying: () => state.playing,
    isSeeking: () => state.seeking,
    speedBoost: () => state.boost,
    videoPaused: () => state.paused,
    emit: () => {
      state.emits += 1
    },
  }
  return { state, controls: new ControlsVisibility(host) }
}

afterEach(() => {
  jest.useRealTimers()
})

describe('ControlsVisibility', () => {
  test('is visible while playing when controls are shown', () => {
    const { state, controls } = setup()
    expect(controls.visible).toBe(true)

    controls.hideNow()
    expect(controls.visible).toBe(false)

    state.playing = false
    expect(controls.visible).toBe(true)
  })

  test('is hidden during speed boost', () => {
    const { state, controls } = setup({ boost: true })
    expect(controls.visible).toBe(false)
    state.boost = false
    expect(controls.visible).toBe(true)
  })

  test('hides controls after the idle delay', () => {
    jest.useFakeTimers()
    const { state, controls } = setup()
    controls.resetIdle(1000)

    jest.advanceTimersByTime(999)
    expect(controls.showControls).toBe(true)

    jest.advanceTimersByTime(1)
    expect(controls.showControls).toBe(false)
    expect(state.emits).toBeGreaterThan(0)
  })

  test('keeps controls while seeking, in the episodes panel, or paused', () => {
    jest.useFakeTimers()
    const { state, controls } = setup()
    state.seeking = true
    controls.resetIdle(1000)
    jest.advanceTimersByTime(2000)
    expect(controls.showControls).toBe(true)

    state.seeking = false
    controls.toggleEpisodes()
    expect(controls.showEpisodes).toBe(true)
    jest.advanceTimersByTime(2000)
    expect(controls.showControls).toBe(true)

    controls.toggleEpisodes()
    state.paused = true
    jest.advanceTimersByTime(2000)
    expect(controls.showControls).toBe(true)
  })

  test('hides immediately when the idle timer resets during speed boost', () => {
    const { state, controls } = setup({ boost: true })
    controls.resetIdle()
    expect(controls.showControls).toBe(false)
    expect(controls.showEpisodes).toBe(false)
    expect(state.emits).toBeGreaterThan(0)
  })

  test('toggles visibility and shows again when hidden', () => {
    const { controls } = setup()
    controls.toggle()
    expect(controls.showControls).toBe(false)

    controls.toggle()
    expect(controls.showControls).toBe(true)
  })

  test('uses the short start delay after first playback', () => {
    jest.useFakeTimers()
    const { controls } = setup()
    controls.prepareStartHide()
    controls.onPlaybackStarted()

    jest.advanceTimersByTime(1199)
    expect(controls.showControls).toBe(true)
    jest.advanceTimersByTime(1)
    expect(controls.showControls).toBe(false)
  })

  test('shows paused controls and clears the idle timer', () => {
    jest.useFakeTimers()
    const { controls } = setup()
    controls.hideNow()
    controls.resetIdle(500)
    controls.showPaused()

    jest.advanceTimersByTime(1000)
    expect(controls.showControls).toBe(true)
  })

  test('clears the idle timer on close of the episodes panel', () => {
    jest.useFakeTimers()
    const { controls } = setup()
    controls.showEpisodes = true
    controls.toggleEpisodes()
    expect(controls.showEpisodes).toBe(false)

    jest.advanceTimersByTime(3000)
    expect(controls.showControls).toBe(false)
  })

  test('clearIdle cancels a scheduled hide', () => {
    jest.useFakeTimers()
    const { controls } = setup()
    controls.resetIdle(500)
    controls.clearIdle()
    jest.advanceTimersByTime(2000)
    expect(controls.showControls).toBe(true)
  })
})
