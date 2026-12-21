import { afterEach, describe, expect, test, vi } from 'vitest'
import { VideoAttachment, type VideoAttachmentHost } from '@/player/video-attachment'
import { LOADING_LOAD_VIDEO } from '@/player/loading-messages'
import { PLAYER_STALL_TIMEOUT_MS } from '@/player/constants'

interface ListenerEntry {
  listener: (event: Event) => void
  once: boolean
}

function createVideo() {
  const listeners = new Map<string, Set<ListenerEntry>>()
  const video = {
    src: '',
    paused: true,
    readyState: 0,
    error: null,
    load: vi.fn(),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    addEventListener: (type: string, listener: (event: Event) => void, options?: { once?: boolean }) => {
      const entries = listeners.get(type) ?? new Set<ListenerEntry>()
      entries.add({ listener, once: Boolean(options?.once) })
      listeners.set(type, entries)
    },
    removeEventListener: (type: string, listener: (event: Event) => void) => {
      for (const entry of listeners.get(type) ?? []) {
        if (entry.listener === listener) listeners.get(type)?.delete(entry)
      }
    },
  }

  return {
    video: video as unknown as HTMLVideoElement,
    dispatch(type: string): void {
      for (const entry of Array.from(listeners.get(type) ?? [])) {
        if (entry.once) listeners.get(type)?.delete(entry)
        entry.listener(new Event(type))
      }
    },
    listenerCount(type: string): number {
      return listeners.get(type)?.size ?? 0
    },
  }
}

function setup() {
  const fake = createVideo()
  const state = {
    video: fake.video as HTMLVideoElement | null,
    url: 'https://cdn.test/episode.mp4' as string | null,
    kind: 'file' as 'hls' | 'file' | null,
    loading: false,
    messages: [] as string[],
    ready: [] as HTMLVideoElement[],
    emits: 0,
    fallbacks: 0,
  }
  const host: VideoAttachmentHost = {
    video: () => state.video,
    sourceUrl: () => state.url,
    sourceKind: () => state.kind,
    canRecoverNow: () => true,
    triggerFallback: () => {
      state.fallbacks += 1
    },
    setLoadingMessage: message => {
      state.messages.push(message)
    },
    setVideoLoading: loading => {
      state.loading = loading
    },
    videoLoading: () => state.loading,
    onReady: video => {
      state.ready.push(video)
    },
    emit: () => {
      state.emits += 1
    },
  }
  return { attachment: new VideoAttachment(host), host, state, fake }
}

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('VideoAttachment', () => {
  test('ignores apply when there is no video element', async () => {
    const { attachment, state } = setup()
    state.video = null

    await attachment.apply()

    expect(state.emits).toBe(0)
  })

  test('clears the video element when no source is available', async () => {
    const { attachment, state, fake } = setup()
    state.url = null

    await attachment.apply()

    expect(fake.video.pause).toHaveBeenCalledTimes(1)
    expect(fake.video.removeAttribute).toHaveBeenCalledWith('src')
    expect(fake.video.load).toHaveBeenCalledTimes(1)
    expect(state.emits).toBe(0)
  })

  test('attaches a native file source and clears loading on the first frame', async () => {
    const { attachment, state, fake } = setup()

    await attachment.apply()

    expect(state.messages).toEqual([LOADING_LOAD_VIDEO])
    expect(state.loading).toBe(true)
    expect(fake.video.src).toBe(state.url)
    expect(fake.video.load).toHaveBeenCalledTimes(1)
    expect(fake.listenerCount('canplay')).toBe(2)
    expect(fake.listenerCount('loadeddata')).toBe(1)
    expect(fake.listenerCount('playing')).toBe(1)
    expect(fake.listenerCount('error')).toBe(1)

    fake.dispatch('playing')
    expect(state.loading).toBe(false)
    fake.dispatch('canplay')
    expect(state.ready).toEqual([fake.video])
  })

  test('falls back when the stall timeout expires', async () => {
    vi.useFakeTimers()
    const { attachment, state } = setup()

    await attachment.apply()
    vi.advanceTimersByTime(PLAYER_STALL_TIMEOUT_MS)

    expect(state.fallbacks).toBe(1)
  })

  test('detach removes listeners and cancels the stall timeout', async () => {
    vi.useFakeTimers()
    const { attachment, state, fake } = setup()

    await attachment.apply()
    attachment.detach()
    vi.advanceTimersByTime(PLAYER_STALL_TIMEOUT_MS)

    expect(state.fallbacks).toBe(0)
    expect(fake.listenerCount('canplay')).toBe(0)
    expect(fake.listenerCount('loadeddata')).toBe(0)
    expect(fake.listenerCount('playing')).toBe(0)
    expect(fake.listenerCount('error')).toBe(0)
  })

  test('delegates video errors to the fallback host without an hls instance', () => {
    const { attachment, state } = setup()

    attachment.handleVideoError()

    expect(state.fallbacks).toBe(1)
  })
})
