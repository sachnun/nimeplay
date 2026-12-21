import { afterEach, describe, expect, test, vi } from 'vitest'
import { mediaRef, isValidMediaKey, posterSrc } from '@/modules/media/object-storage'

describe('isValidMediaKey', () => {
  test('accepts known media folders', () => {
    expect(isValidMediaKey('posters/abcd.webp')).toBe(true)
    expect(isValidMediaKey('characters/ab_cd.webp')).toBe(true)
    expect(isValidMediaKey('voiceactors/ABC-123.webp')).toBe(true)
  })

  test('rejects unknown folders and traversal', () => {
    expect(isValidMediaKey('')).toBe(false)
    expect(isValidMediaKey('secrets/abcd.webp')).toBe(false)
    expect(isValidMediaKey('posters/../../etc/passwd')).toBe(false)
    expect(isValidMediaKey('/posters/abcd.webp')).toBe(false)
    expect(isValidMediaKey('posters/abcd.webp?x=1')).toBe(false)
  })
})

describe('posterSrc', () => {
  afterEach(() => vi.unstubAllEnvs())

  test('returns an empty string for missing values', () => {
    expect(posterSrc(null)).toBe('')
    expect(posterSrc(undefined)).toBe('')
    expect(posterSrc('')).toBe('')
  })

  test('keeps external urls as they are', () => {
    expect(posterSrc('https://cdn.myanimelist.net/images/1.jpg')).toBe('https://cdn.myanimelist.net/images/1.jpg')
    expect(posterSrc('/api/image?id=1')).toBe('/api/image?id=1')
  })

  test('maps media keys and legacy media paths to the direct bucket url', () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', 'https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech')
    expect(posterSrc('posters/abcd.webp')).toBe(
      'https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech/nimeplay/posters/abcd.webp',
    )
    expect(posterSrc('/media/posters/abcd.webp')).toBe(
      'https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech/nimeplay/posters/abcd.webp',
    )
  })

  test('keeps an already direct bucket url unchanged', () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', 'https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech/')
    expect(posterSrc('https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech/nimeplay/posters/abcd.webp')).toBe(
      'https://br-test.storage.c-4.ap-southeast-1.aws.neon.tech/nimeplay/posters/abcd.webp',
    )
  })

  test('uses static placeholders for a local storage endpoint', () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', 'http://localhost:9000')
    expect(posterSrc('posters/abcd.webp')).toBe('/placeholder/poster.webp')
    expect(posterSrc('/media/posters/abcd.webp')).toBe('/placeholder/poster.webp')
    expect(posterSrc('characters/abcd.webp')).toBe('/placeholder/square.webp')
  })

  test('does not emit a local media path when no storage endpoint is configured', () => {
    expect(posterSrc('posters/abcd.webp')).toBe('')
  })
})

describe('mediaRef', () => {
  test('builds a random key per media type', () => {
    const poster = mediaRef('https://cdn.example/p.jpg', 'posters')
    const character = mediaRef('https://cdn.example/c.jpg', 'characters')
    expect(poster?.sourceUrl).toBe('https://cdn.example/p.jpg')
    expect(poster?.key).toMatch(/^posters\/[0-9a-f]{32}\.webp$/)
    expect(character?.key).toMatch(/^characters\/[0-9a-f]{32}\.webp$/)
    expect(poster?.key).not.toBe(mediaRef('https://cdn.example/p.jpg', 'posters')?.key)
  })

  test('rejects missing and non http urls', () => {
    expect(mediaRef(null, 'posters')).toBeNull()
    expect(mediaRef('', 'posters')).toBeNull()
    expect(mediaRef('/relative.jpg', 'posters')).toBeNull()
    expect(mediaRef('ftp://cdn.example/p.jpg', 'posters')).toBeNull()
  })
})
