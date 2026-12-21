import { afterEach, describe, expect, test, vi } from 'vitest'

vi.mock('@/modules/media/mega', () => ({ streamMega: vi.fn() }))

import { streamMega } from '@/modules/media/mega'
import { MEDIA_CACHE_MAX_BYTES } from '@/server/config'
import {
  finalize,
  finalizeMedia,
  isPlaylistResponse,
  isPlaylistUrl,
  mediaContentType,
  respondMega,
  sendFile,
  sendPlaylist,
} from '@/modules/media/media-response'

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('mediaContentType', () => {
  test('keeps explicit non generic upstream content types', () => {
    expect(mediaContentType('video/webm', new URL('https://cdn.example/v.mp4'))).toBe('video/webm')
  })

  test('infers the type from the target extension when upstream is generic or missing', () => {
    expect(mediaContentType('application/octet-stream', new URL('https://cdn.example/v.mp4'))).toBe('video/mp4')
    expect(mediaContentType(null, new URL('https://cdn.example/stream.m3u8'))).toBe('application/vnd.apple.mpegurl')
    expect(mediaContentType(null, new URL('https://cdn.example/unknown.xyz'))).toBeNull()
  })
})

describe('playlist detection', () => {
  test('recognizes playlist urls and content types case insensitively', () => {
    expect(isPlaylistUrl(new URL('https://cdn.example/path/master.M3U8?x=1'))).toBe(true)
    expect(isPlaylistUrl(new URL('https://cdn.example/v.mp4'))).toBe(false)
    expect(isPlaylistResponse('application/X-MPEGURL; charset=utf-8')).toBe(true)
    expect(isPlaylistResponse('video/mp4')).toBe(false)
    expect(isPlaylistResponse(null)).toBe(false)
  })
})

describe('sendFile', () => {
  test('preserves body, length, range and cacheable defaults', async () => {
    const response = new Response(new Uint8Array([1, 2, 3]), {
      status: 206,
      headers: {
        'content-length': '3',
        'content-range': 'bytes 0-2/10',
        'accept-ranges': 'bytes',
      },
    })

    const sent = sendFile(response, 'video/mp4')

    expect(sent.status).toBe(206)
    expect(sent.headers.get('content-type')).toBe('video/mp4')
    expect(sent.headers.get('content-length')).toBe('3')
    expect(sent.headers.get('content-range')).toBe('bytes 0-2/10')
    expect(sent.headers.get('accept-ranges')).toBe('bytes')
    expect(sent.headers.get('cache-control')).toBeNull()
    expect(Array.from(new Uint8Array(await sent.arrayBuffer()))).toEqual([1, 2, 3])
  })

  test('marks large full files as no-store and preserves accept-ranges none', () => {
    const response = new Response(new Uint8Array(1), {
      status: 200,
      headers: {
        'content-length': String(MEDIA_CACHE_MAX_BYTES + 1),
        'accept-ranges': 'none',
      },
    })

    const sent = sendFile(response, null)

    expect(sent.headers.get('content-type')).toBe('application/octet-stream')
    expect(sent.headers.get('accept-ranges')).toBe('none')
    expect(sent.headers.get('cache-control')).toBe('no-store')
  })

  test('returns a 502 when the upstream body is empty', async () => {
    const sent = sendFile(new Response(null, { status: 200 }), 'video/mp4')

    expect(sent.status).toBe(502)
    expect(await sent.json()).toEqual({ message: 'Empty upstream response' })
  })
})

describe('finalizeMedia', () => {
  test('removes range and unusable length headers from non partial responses', () => {
    const response = new Response(null, {
      status: 200,
      headers: {
        'content-range': 'bytes 0-1/10',
        'content-length': '0',
      },
    })

    const finalized = finalizeMedia(response, 'public, max-age=15')

    expect(finalized.status).toBe(200)
    expect(finalized.headers.get('content-range')).toBeNull()
    expect(finalized.headers.get('content-length')).toBeNull()
    expect(finalized.headers.get('cache-control')).toBe('public, max-age=15')
  })

  test('keeps range and length on partial responses', () => {
    const response = new Response(null, {
      status: 206,
      headers: {
        'content-range': 'bytes 0-1/10',
        'content-length': '2',
      },
    })

    const finalized = finalizeMedia(response)

    expect(finalized.headers.get('content-range')).toBe('bytes 0-1/10')
    expect(finalized.headers.get('content-length')).toBe('2')
    expect(finalized.headers.get('cache-control')).toBe('public, max-age=600')
  })
})

describe('finalize', () => {
  test('sets the cache control header on a new response', async () => {
    const response = new Response('body', { status: 207 })

    const finalized = finalize(response, 'no-store')

    expect(finalized.status).toBe(207)
    expect(finalized.headers.get('cache-control')).toBe('no-store')
    expect(await finalized.text()).toBe('body')
  })
})

describe('sendPlaylist', () => {
  test('rewrites playlist entries and applies the content type', async () => {
    const response = new Response('#EXTM3U\nsegment-1.ts\n', {
      headers: { 'content-type': 'application/x-mpegurl' },
    })
    const target = new URL('https://cdn.example/hls/index.m3u8')

    const sent = await sendPlaylist(response, target, 'application/x-mpegurl')
    const text = await sent.text()

    expect(sent.headers.get('content-type')).toBe('application/x-mpegurl')
    expect(text).toContain('#EXTM3U')
    expect(text).toContain('/media/stream/')
    expect(text).not.toContain('segment-1.ts')
  })

  test('defaults the content type for playlists', async () => {
    const sent = await sendPlaylist(
      new Response('#EXTM3U\n'),
      new URL('https://cdn.example/index.m3u8'),
      null,
    )
    expect(sent.headers.get('content-type')).toBe('application/vnd.apple.mpegurl')
  })
})

describe('respondMega', () => {
  test('returns a 206 response with range headers', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]))
        controller.close()
      },
    })
    vi.mocked(streamMega).mockResolvedValue({
      body,
      status: 206,
      contentType: 'video/mp4',
      start: 1,
      end: 3,
      total: 10,
    })

    const response = await respondMega('mega-key', new URL('https://cdn.example/v.mp4'), 'bytes=1-3')

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 1-3/10')
    expect(response.headers.get('content-length')).toBe('3')
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3])
  })

  test('returns a 502 when mega streaming fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(streamMega).mockRejectedValue(new Error('boom'))

    const response = await respondMega('mega-key', new URL('https://cdn.example/v.mp4'), undefined)

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ message: 'Failed to fetch stream' })
    expect(error).toHaveBeenCalled()
  })
})
