import { describe, expect, test } from 'vitest'
import { gphotoHlsUrl, gphotoSignedUrlTtlMs, gphotoVideoFormat, gphotoVideoUrl, isGphotoPlaybackUrl, isValidMediaKey, needsGphotoBearer } from './hls'

describe('photo hls helpers', () => {
  test('builds the gphoto hls url with an optional content version', () => {
    expect(gphotoHlsUrl('AF1Qip_abc123')).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=mm,hls-vm')
    expect(gphotoHlsUrl('AF1Qip_abc123', 7)).toBe(
      'https://lh3.googleusercontent.com/p/AF1Qip_abc123=iv7-mm,hls-vm',
    )
  })

  test('builds direct mp4 urls for the available source height', () => {
    expect(gphotoVideoUrl('AF1Qip_abc123', null, 1080)).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=m37')
    expect(gphotoVideoUrl('AF1Qip_abc123', 7, 720)).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=iv7-m22')
    expect(gphotoVideoUrl('AF1Qip_abc123', null, 480)).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=m18')
    expect(gphotoVideoUrl('AF1Qip_abc123')).toBe('https://lh3.googleusercontent.com/p/AF1Qip_abc123=m22')
    expect(gphotoVideoFormat(816)).toBe('m37')
    expect(gphotoVideoFormat(546)).toBe('m22')
    expect(gphotoVideoFormat(364)).toBe('m18')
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
