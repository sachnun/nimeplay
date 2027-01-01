import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const envState = vi.hoisted(() => ({
  env: { GPHOTO_AUTH_DATA: 'androidId=android-1&Email=user@example.com&Token=master-token' } as Record<
    string,
    string
  >,
}))

vi.mock('cloudflare:workers', () => ({
  env: envState.env,
  waitUntil: (promise: Promise<unknown>) => void promise,
}))

const { clearGphotoTokenCache } = await import('@/modules/gphoto/auth')
const { streamGphotoResponse } = await import('@/modules/gphoto/stream')

function authResponse(token: string): Response {
  return new Response(`Auth=${token}\nExpiry=9999999999\n`, { status: 200 })
}

describe('streamGphotoResponse', () => {
  beforeEach(() => {
    clearGphotoTokenCache()
    envState.env.GPHOTO_AUTH_DATA = 'androidId=android-1&Email=user@example.com&Token=master-token'
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('fetches directly with bearer auth and rewrites playlists through the proxy path', async () => {
    const target = 'https://lh3.googleusercontent.com/p/media-key=mm,hls-vm'
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === target) {
        return new Response(
          [
            '#EXTM3U',
            '#EXT-X-STREAM-INF:BANDWIDTH=1000000',
            'https://manifest.googlevideo.com/api/manifest/hls_variant/index.m3u8?expire=9999999999',
          ].join('\n'),
          { status: 200, headers: { 'content-type': 'application/vnd.apple.mpegurl' } },
        )
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoResponse(new Request('https://nimeplay.web.id/media/stream/token.m3u8'), {
      url: target,
      gphoto: true,
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const body = await response.text()
    expect(body).toContain('#EXTM3U')
    expect(body).not.toContain('manifest.googlevideo.com')
    expect(body).toMatch(/\/media\/stream\/[A-Za-z0-9_-]+\.m3u8/)

    const streamCall = fetchMock.mock.calls.find(call => String(call[0]) === target)
    expect(streamCall).toBeDefined()
    expect(String(streamCall?.[0])).not.toContain('bebas.eu.cc')
    const headers = new Headers(streamCall?.[1]?.headers)
    expect(headers.get('authorization')).toBe('Bearer ya29.token')
  })

  test('proxies direct video requests in bounded upstream chunk ranges', async () => {
    const target = 'https://lh3.googleusercontent.com/p/media-key=m37'
    const direct = 'https://rr1---sn.googlevideo.com/videoplayback?id=1&expire=9999999999'
    const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === target) return new Response(null, { status: 302, headers: { location: direct } })
      if (url === direct) {
        return new Response(payload, {
          status: 206,
          headers: {
            'content-type': 'video/mp4',
            'content-range': 'bytes 0-8/9',
            'content-length': '9',
          },
        })
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoResponse(
      new Request('https://nimeplay.web.id/media/stream/token.mp4', { headers: { range: 'bytes=0-' } }),
      { url: target, gphoto: true },
    )

    expect(response.status).toBe(206)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('content-range')).toBe('bytes 0-8/9')
    expect(response.headers.get('content-length')).toBe('9')
    expect(response.headers.get('content-type')).toBe('video/mp4')
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(payload)

    const targetCall = fetchMock.mock.calls.find(call => String(call[0]) === target)
    expect(new Headers(targetCall?.[1]?.headers).get('authorization')).toBe('Bearer ya29.token')
    const directCall = fetchMock.mock.calls.find(call => String(call[0]) === direct)
    const directHeaders = new Headers(directCall?.[1]?.headers)
    expect(directHeaders.get('range')).toBe('bytes=0-1048575')
    expect(directHeaders.get('authorization')).toBeNull()
  })

  test('rejects direct video redirects to non-google hosts', async () => {
    const target = 'https://lh3.googleusercontent.com/p/media-key=m37'
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async input => {
        if (String(input) === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
        return new Response(null, { status: 302, headers: { location: 'https://evil.example/video.mp4' } })
      }),
    )

    const response = await streamGphotoResponse(new Request('https://nimeplay.web.id/media/stream/token.mp4'), {
      url: target,
      gphoto: true,
    })

    expect(response.status).toBe(502)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  test('detects a gphoto hls playlist from the url even without a playlist content type', async () => {
    const target = 'https://lh3.googleusercontent.com/p/media-key=iv4-mm,hls-vm'
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === target) {
        return new Response(
          ['#EXTM3U', '#EXT-X-STREAM-INF:BANDWIDTH=1000000', 'https://manifest.googlevideo.com/index.m3u8'].join(
            '\n',
          ),
          { status: 200, headers: { 'content-type': 'application/octet-stream' } },
        )
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoResponse(new Request('https://nimeplay.web.id/media/stream/token.m3u8'), {
      url: target,
      gphoto: true,
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('mpegurl')
    const body = await response.text()
    expect(body).not.toContain('manifest.googlevideo.com')
    expect(body).toMatch(/\/media\/stream\/[A-Za-z0-9_-]+\.m3u8/)
  })

  test('streams googlevideo segments with range headers and no bearer token', async () => {
    const target = 'https://rr1---sn.googlevideo.com/videoplayback/seg.ts'
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 206,
        headers: {
          'content-type': 'video/mp2t',
          'content-length': '3',
          'content-range': 'bytes 0-2/3',
          'accept-ranges': 'bytes',
        },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoResponse(
      new Request('https://nimeplay.web.id/media/stream/token.ts', { headers: { range: 'bytes=0-2' } }),
      { url: target, gphoto: true },
    )

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-2/3')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    const init = fetchMock.mock.calls[0]?.[1]
    const headers = new Headers(init?.headers)
    expect(headers.get('range')).toBe('bytes=0-2')
    expect(headers.get('authorization')).toBeNull()
  })

  test('maps expired upstream streams to a no-store 403', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async input => {
        if (String(input) === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
        return new Response('gone', { status: 403 })
      }),
    )

    const response = await streamGphotoResponse(new Request('https://nimeplay.web.id/media/stream/token.m3u8'), {
      url: 'https://lh3.googleusercontent.com/p/media-key=mm,hls-vm',
      gphoto: true,
    })

    expect(response.status).toBe(403)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  test('rejects non-google stream hosts', async () => {
    const response = await streamGphotoResponse(new Request('https://nimeplay.web.id/media/stream/token.m3u8'), {
      url: 'https://evil.example/video.m3u8',
      gphoto: true,
    })
    expect(response.status).toBe(400)
  })
})
