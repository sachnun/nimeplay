import { describe, expect, it, vi } from 'vitest'
import { EpisodeSourceResolver, fallbackCandidates, recoveryAllowed, type ResolutionHost } from '@/player/source-resolution'
import type { EpisodeStream } from '@/shared/types/player'

const streamOf = (quality: string): EpisodeStream => ({ playUrl: `https://cdn/${quality}.m3u8`, kind: 'hls', quality })

function createHost(available: string[] = ['720p', '1080p', '360p']) {
  const applied: (EpisodeStream | null)[] = []
  const messages: string[] = []
  const state = { qualities: available, native: false, currentTime: 0 }

  const host: ResolutionHost = {
    qualities: () => state.qualities,
    fetchStream: vi.fn(async (quality: string) => (quality === '720p' ? streamOf(quality) : null)),
    applyStream: stream => {
      applied.push(stream)
      state.native = Boolean(stream)
      return Boolean(stream)
    },
    showNative: () => state.native,
    videoCurrentTime: () => state.currentTime,
    setLoadingMessage: message => {
      messages.push(message)
    },
    setResolving: () => {},
    clearStream: () => {
      state.native = false
    },
    emit: () => {},
  }

  return { host, applied, messages, state }
}

describe('fallbackCandidates', () => {
  it('starts with the requested quality and follows sorted order', () => {
    expect(fallbackCandidates(['360p', '1080p', '720p'], '720p')).toEqual(['720p', '360p', '1080p'])
  })

  it('deduplicates qualities', () => {
    expect(fallbackCandidates(['720p', '720p', '360p'], '720p')).toEqual(['720p', '360p'])
  })
})

describe('recoveryAllowed', () => {
  it('blocks recovery inside the cooldown window', () => {
    expect(recoveryAllowed(1_000, 1_500, 1_000)).toBe(false)
  })

  it('allows recovery once the cooldown elapsed', () => {
    expect(recoveryAllowed(1_000, 2_000, 1_000)).toBe(true)
  })
})

describe('EpisodeSourceResolver', () => {
  it('applies the requested quality when the source resolves', async () => {
    const { host, applied } = createHost()
    await new EpisodeSourceResolver(host).play('720p')
    expect(applied).toEqual([streamOf('720p')])
  })

  it('falls back to the next candidate when the first quality fails', async () => {
    const { host, applied } = createHost()
    host.fetchStream = vi.fn(async (quality: string) => (quality === '1080p' ? streamOf(quality) : null))

    await new EpisodeSourceResolver(host).play('720p')

    expect(applied.at(-1)).toEqual(streamOf('1080p'))
  })

  it('stops applying streams once the session is invalidated', async () => {
    const { host, applied } = createHost()
    const pending: { resolve: (stream: EpisodeStream | null) => void } = { resolve: () => {} }
    host.fetchStream = vi.fn(
      () =>
        new Promise<EpisodeStream | null>(resolve => {
          pending.resolve = resolve
        }),
    )

    const resolution = new EpisodeSourceResolver(host)
    const playing = resolution.play('720p')
    resolution.invalidate()
    pending.resolve(streamOf('720p'))
    await playing

    expect(applied).toEqual([])
  })

  it('ignores fallback triggers while the video already started', () => {
    const { host } = createHost()
    const resolution = new EpisodeSourceResolver(host)
    const fetchSpy = vi.spyOn(host, 'fetchStream')

    host.videoCurrentTime = () => 12
    resolution.triggerFallback()

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reports the other-source notice while walking candidates', async () => {
    const { host, messages } = createHost()
    host.fetchStream = vi.fn(async (quality: string) => (quality === '360p' ? streamOf(quality) : null))

    await new EpisodeSourceResolver(host).play('720p')

    expect(messages).toContain('Mencoba sumber video lain...')
  })

  it('uses the live fallback fetch before ordinary candidates when playback fails', async () => {
    const { host, applied } = createHost(['720p'])
    const mirror = streamOf('mirror')
    host.fetchFallback = vi.fn(async () => mirror)
    const resolution = new EpisodeSourceResolver(host)

    await resolution.play('720p')
    resolution.triggerFallback()

    await vi.waitFor(() => expect(applied).toContainEqual(mirror))
    expect(host.fetchFallback).toHaveBeenCalledWith('720p')
  })
})
