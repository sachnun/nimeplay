import { describe, expect, test } from 'vitest'
import { MissingVideoError, sanitizeErrorMessage } from './errors'

describe('sanitizeErrorMessage', () => {
  test('keeps missing video reasons intact', () => {
    expect(sanitizeErrorMessage(new MissingVideoError('episode_missing', 'episode not found at source'))).toBe(
      'episode not found at source',
    )
    expect(sanitizeErrorMessage(new MissingVideoError('mirrors_empty', 'source has no video mirrors'))).toBe(
      'source has no video mirrors',
    )
  })
  test('removes urls and secret query values', () => {
    const message = sanitizeErrorMessage(
      new Error('Command failed: ffmpeg https://cdn.example/ep.mp4?token=secret&expire=123 cookie=abc'),
    )
    expect(message).not.toContain('https://')
    expect(message).not.toContain('secret')
    expect(message).not.toContain('expire=123')
    expect(message).toContain('[url]')
    expect(message).toContain('[redacted]')
  })

  test('redacts bearer tokens and auth headers', () => {
    const message = sanitizeErrorMessage(
      new Error(
        'request failed authorization: Bearer ya29.secret-token Cookie: session=abc; other=def Token=master-token',
      ),
    )
    expect(message).not.toContain('ya29.secret-token')
    expect(message).not.toContain('session=abc')
    expect(message).not.toContain('master-token')
    expect(message).toContain('authorization: [redacted]')
    expect(sanitizeErrorMessage(new Error('failed with Bearer ya29.secret'))).toBe(
      'failed with Bearer [redacted]',
    )
  })

  test('truncates long errors and handles empty input', () => {
    expect(sanitizeErrorMessage('x'.repeat(900))).toHaveLength(500)
    expect(sanitizeErrorMessage('')).toBe('unknown error')
  })
})
