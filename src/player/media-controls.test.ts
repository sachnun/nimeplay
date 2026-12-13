import { afterEach, describe, expect, it, vi } from 'vitest'
import { installMediaHandlers, type MediaHandlerTargets } from '@/player/media-controls'

function targets(): MediaHandlerTargets {
  return {
    play: vi.fn(),
    pause: vi.fn(),
    seekBackward: vi.fn(),
    seekForward: vi.fn(),
    previousTrack: vi.fn(),
    nextTrack: vi.fn(),
  }
}

describe('installMediaHandlers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('binds every media action to its target', () => {
    const handlers = new Map<string, MediaSessionActionHandler | null>()
    vi.stubGlobal('navigator', {
      mediaSession: {
        setActionHandler: (action: string, handler: MediaSessionActionHandler | null) => handlers.set(action, handler),
      },
    })

    const actions = targets()
    installMediaHandlers(actions)

    handlers.get('play')?.({ action: 'play' })
    handlers.get('pause')?.({ action: 'pause' })
    handlers.get('seekbackward')?.({ action: 'seekbackward' })
    handlers.get('seekforward')?.({ action: 'seekforward', seekOffset: 30 })
    handlers.get('previoustrack')?.({ action: 'previoustrack' })
    handlers.get('nexttrack')?.({ action: 'nexttrack' })

    expect(actions.play).toHaveBeenCalledOnce()
    expect(actions.pause).toHaveBeenCalledOnce()
    expect(actions.seekBackward).toHaveBeenCalledWith(10)
    expect(actions.seekForward).toHaveBeenCalledWith(30)
    expect(actions.previousTrack).toHaveBeenCalledOnce()
    expect(actions.nextTrack).toHaveBeenCalledOnce()
  })

  it('does nothing without a media session', () => {
    vi.stubGlobal('navigator', {})
    const actions = targets()

    expect(() => installMediaHandlers(actions)).not.toThrow()
    expect(actions.play).not.toHaveBeenCalled()
  })
})
