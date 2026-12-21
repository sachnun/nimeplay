import { afterEach, describe, expect, vi, test } from 'vitest'
import { mediaArtwork, setMediaHandler, setMediaPlaybackState, updateMediaMetadata } from '@/player/media-session'

const originalNavigator = globalThis.navigator

function replaceNavigator(value: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true })
}

afterEach(() => {
  Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true })
  delete (globalThis as { MediaMetadata?: unknown }).MediaMetadata
})

describe('mediaArtwork', () => {
  test('returns an empty list without a source', () => {
    expect(mediaArtwork('', null)).toEqual([])
  })

  test('builds one artwork entry per size using the fallback', () => {
    const artwork = mediaArtwork('', 'https://cdn.test/poster.jpg')
    expect(artwork).toHaveLength(5)
    expect(artwork.map(entry => entry.sizes)).toEqual(['96x96', '192x192', '256x256', '384x384', '512x512'])
    expect(artwork.every(entry => entry.src === 'https://cdn.test/poster.jpg')).toBe(true)
  })
})

describe('updateMediaMetadata', () => {
  test('sets media session metadata', () => {
    class FakeMetadata {
      constructor(readonly init: MediaMetadataInit) {}
    }
    ;(globalThis as { MediaMetadata?: unknown }).MediaMetadata = FakeMetadata
    const session: { metadata: FakeMetadata | null } = { metadata: null }
    replaceNavigator({ mediaSession: session })

    updateMediaMetadata({ title: 'Episode 3', episodeNumber: 3, album: 'Show', artwork: [] })

    expect(session.metadata).toBeInstanceOf(FakeMetadata)
    expect(session.metadata?.init.title).toBe('Episode 3')
    expect(session.metadata?.init.artist).toBe('Episode 3')
  })

  test('does nothing without media session support', () => {
    replaceNavigator({})
    expect(() => updateMediaMetadata({ title: 'x', episodeNumber: 1, album: 'y', artwork: [] })).not.toThrow()
  })
})

describe('setMediaPlaybackState', () => {
  test('mirrors the playback state', () => {
    const session = { playbackState: 'none' }
    replaceNavigator({ mediaSession: session })

    setMediaPlaybackState(true)
    expect(session.playbackState).toBe('playing')
    setMediaPlaybackState(false)
    expect(session.playbackState).toBe('paused')
  })
})

describe('setMediaHandler', () => {
  test('registers handlers and swallows unsupported actions', () => {
    const setActionHandler = vi.fn()
    replaceNavigator({ mediaSession: { setActionHandler } })

    const handler = vi.fn()
    setMediaHandler('play', handler)
    expect(setActionHandler).toHaveBeenCalledWith('play', handler)

    setActionHandler.mockImplementation(() => {
      throw new Error('unsupported')
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => setMediaHandler('nexttrack', null)).not.toThrow()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
