import { afterEach, describe, expect, test, vi } from 'vitest'
import { probeUrl } from '@/server/net/http'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('probeUrl', () => {
  test('returns status and content type without buffering the body', async () => {
    let cancelled = false
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024))
      },
      cancel() {
        cancelled = true
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(body, { status: 206, headers: { 'content-type': 'video/mp4' } }),
    )

    const result = await probeUrl('https://cdn.example/video.mp4', {
      headers: { Range: 'bytes=0-15' },
      timeoutMs: 1000,
    })

    expect(result).toEqual({ status: 206, contentType: 'video/mp4' })
    expect(cancelled).toBe(true)
  })

  test('returns null when the network request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))

    expect(await probeUrl('https://cdn.example/video.mp4', { timeoutMs: 1000 })).toBeNull()
  })
})
