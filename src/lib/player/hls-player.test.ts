import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import { HlsAttachment } from './hls-player'

interface FakeHls {
  destroy: () => void
  config: { maxBufferLength: number }
  recoverMediaError: () => void
  startLoad: () => void
}

function fakeHls(): FakeHls {
  return {
    destroy: jest.fn(),
    config: { maxBufferLength: 60 },
    recoverMediaError: jest.fn(),
    startLoad: jest.fn(),
  }
}

function setInstance(attachment: HlsAttachment, hls: FakeHls): void {
  ;(attachment as unknown as { hls: FakeHls }).hls = hls
}

const decodeError = { code: 3 } as MediaError

beforeEach(() => {
  ;(globalThis as { MediaError?: unknown }).MediaError = { MEDIA_ERR_DECODE: 3 }
})

afterEach(() => {
  delete (globalThis as { MediaError?: unknown }).MediaError
})

describe('HlsAttachment', () => {
  test('falls back when no hls instance exists', () => {
    const triggerFallback = jest.fn()
    const attachment = new HlsAttachment({ canRecoverNow: () => true, triggerFallback })

    attachment.handleVideoError(null)
    attachment.handleVideoError(decodeError)

    expect(triggerFallback).toHaveBeenCalledTimes(2)
  })

  test('recovers decode errors when the cooldown allows it', () => {
    const triggerFallback = jest.fn()
    const attachment = new HlsAttachment({ canRecoverNow: () => true, triggerFallback })
    const hls = fakeHls()
    setInstance(attachment, hls)

    attachment.handleVideoError(decodeError)

    expect(hls.recoverMediaError).toHaveBeenCalledTimes(1)
    expect(triggerFallback).not.toHaveBeenCalled()
  })

  test('does not recover or fall back when the cooldown blocks it', () => {
    const triggerFallback = jest.fn()
    const attachment = new HlsAttachment({ canRecoverNow: () => false, triggerFallback })
    const hls = fakeHls()
    setInstance(attachment, hls)

    attachment.handleVideoError(decodeError)

    expect(hls.recoverMediaError).not.toHaveBeenCalled()
    expect(triggerFallback).not.toHaveBeenCalled()
  })

  test('updates the max buffer length of the active instance', () => {
    const attachment = new HlsAttachment({ canRecoverNow: () => true, triggerFallback: () => {} })
    const hls = fakeHls()
    setInstance(attachment, hls)

    attachment.setMaxBufferLength(120)
    expect(hls.config.maxBufferLength).toBe(120)

    attachment.setMaxBufferLength(60)
    expect(hls.config.maxBufferLength).toBe(60)
  })

  test('destroys the instance once', () => {
    const attachment = new HlsAttachment({ canRecoverNow: () => true, triggerFallback: () => {} })
    const hls = fakeHls()
    setInstance(attachment, hls)

    attachment.destroy()
    attachment.destroy()

    expect(hls.destroy).toHaveBeenCalledTimes(1)
    expect(() => attachment.setMaxBufferLength(1)).not.toThrow()
  })
})
