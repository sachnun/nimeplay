import { describe, expect, test } from 'vitest'
import { registerVideoEvents } from '@/player/video-events'

function fakeVideo() {
  const target = new EventTarget()
  const video = Object.assign(target, { id: 'video' }) as unknown as HTMLVideoElement
  return { target, video }
}

describe('registerVideoEvents', () => {
  test('routes video events to the handlers with the element', () => {
    const { target, video } = fakeVideo()
    const seen: string[] = []

    const cleanup = registerVideoEvents(video, {
      onPlay: () => seen.push('play'),
      onPause: () => seen.push('pause'),
      onPlaying: () => seen.push('playing'),
      onEnded: () => seen.push('ended'),
      onTimeUpdate: el => seen.push(`timeupdate:${el === video}`),
      onDurationChange: () => seen.push('durationchange'),
      onProgress: () => seen.push('progress'),
      onVolumeChange: () => seen.push('volumechange'),
    })

    for (const type of [
      'play',
      'pause',
      'playing',
      'ended',
      'timeupdate',
      'durationchange',
      'progress',
      'volumechange',
    ])
      target.dispatchEvent(new Event(type))

    expect(seen).toEqual([
      'play',
      'pause',
      'playing',
      'ended',
      'timeupdate:true',
      'durationchange',
      'progress',
      'volumechange',
    ])
    cleanup()
  })

  test('removes every listener on cleanup', () => {
    const { target, video } = fakeVideo()
    let calls = 0
    const cleanup = registerVideoEvents(video, {
      onPlay: () => calls++,
      onPause: () => calls++,
      onPlaying: () => calls++,
      onEnded: () => calls++,
      onTimeUpdate: () => calls++,
      onDurationChange: () => calls++,
      onProgress: () => calls++,
      onVolumeChange: () => calls++,
    })

    cleanup()
    for (const type of [
      'play',
      'pause',
      'playing',
      'ended',
      'timeupdate',
      'durationchange',
      'progress',
      'volumechange',
    ])
      target.dispatchEvent(new Event(type))

    expect(calls).toBe(0)
  })
})
