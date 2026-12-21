import { describe, expect, test } from 'vitest'
import { gphotoHlsUrl, gphotoSignedUrlTtlMs, isGphotoPlaybackUrl, isValidMediaKey, needsGphotoBearer } from './hls'

describe('photo hls helpers', () => {
  test('builds the gphoto hls url with an optional content version', () => {
    expect(gphotoHlsUrl('AF1Qip_abc123')).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=mm,hls-vm')
    expect(gphotoHlsUrl('AF1Qip_abc123', 7)).toBe(
      'https://lh3.googleusercontent.com/p/AF1Qip_abc123=iv7-mm,hls-vm',
    )
  })

  test('rejects invalid media keys', () => {
    expect(() => gphotoHlsUrl('')).toThrow('invalid gphoto media key')
    expect(() => gphotoHlsUrl('bad/key')).toThrow('invalid gphoto media key')
    expect(isValidMediaKey('abcDEF123_-')).toBe(true)
  })

  test('allows only google media playback hosts', () => {
    expect(isGphotoPlaybackUrl('https://lh3.googleusercontent.com/video')).toBe(true)
    expect(isGphotoPlaybackUrl('https://rr1---sn.googlevideo.com/video')).toBe(true)
    expect(isGphotoPlaybackUrl('http://lh3.googleusercontent.com/video')).toBe(false)
    expect(isGphotoPlaybackUrl('https://example.com/video')).toBe(false)
  })

  test('detects bearer hosts and signed url expiry', () => {
    expect(needsGphotoBearer('https://lh3.googleusercontent.com/video')).toBe(true)
    expect(needsGphotoBearer('https://rr1---sn.googlevideo.com/video')).toBe(false)
    expect(needsGphotoBearer('https://evil.example/?x=googleusercontent.com')).toBe(false)
    const now = 1_000_000
    expect(gphotoSignedUrlTtlMs('https://lh3.googleusercontent.com/p/x?expire=1070', now)).toBe(40_000)
    expect(gphotoSignedUrlTtlMs('https://lh3.googleusercontent.com/p/x', now)).toBe(2 * 60 * 60 * 1000)
  })
})
