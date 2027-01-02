import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({
  env: {},
  waitUntil: (promise: Promise<unknown>) => void promise,
}))

const { createStreamToken } = await import('@/modules/media/stream-token')
const { normalizeRange } = await import('@/modules/media/media-range')
const { streamResponse } = await import('@/modules/media/stream-handler')

const SEEK = { range: 'bytes=100-199' }
const UPSTREAM_HEADERS = { Referer: 'https://ref.example' }

function upstream(status: number, headers: Record<string, string>): Response {
  return new Response(new Uint8Array(100), { status, headers })
}

function headerNames(response: Response): string[] {
  return [...response.headers.keys()].map(name => name.toLowerCase())
}

async function call(
  requestHeaders: Record<string, string> = SEEK,
  tokenHeaders: Record<string, string> | undefined = UPSTREAM_HEADERS,
  target = 'https://cdn.example.com/video.mp4',
): Promise<Response> {
  const token = await createStreamToken(target, tokenHeaders)
  return streamResponse(new Request('https://nimeplay.web.id/media/stream/token.mp4', { headers: requestHeaders }), token)
}

describe('normalizeRange', () => {
  test('caps an open-ended range to the requested chunk size', () => {
    expect(normalizeRange('bytes=0-', 1024 * 1024)).toBe('bytes=0-1048575')
  })

  test('caps an open-ended range that starts past zero', () => {
    expect(normalizeRange('bytes=100-', 1024)).toBe('bytes=100-1123')
  })

  test('caps a closed range wider than the window', () => {
    expect(normalizeRange('bytes=100-5000', 1024)).toBe('bytes=100-1123')
  })

  test('leaves a closed range untouched', () => {
    expect(normalizeRange('bytes=100-199')).toBe('bytes=100-199')
  })
})

describe('stream request guard', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('rejects a stream opened directly in a new tab or address bar', async () => {
    const token = await createStreamToken('https://cdn.example.com/video.mp4', UPSTREAM_HEADERS)
    const response = await streamResponse(
      new Request('https://nimeplay.web.id/media/stream/token.mp4', {
        headers: {
          'sec-fetch-site': 'none',
          'sec-fetch-mode': 'navigate',
          'sec-fetch-dest': 'document',
        },
      }),
      token,
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(fetch).not.toHaveBeenCalled()
  })

  test('rejects cross-site stream requests', async () => {
    const token = await createStreamToken('https://cdn.example.com/video.mp4', UPSTREAM_HEADERS)
    const response = await streamResponse(
      new Request('https://nimeplay.web.id/media/stream/token.mp4', {
        headers: {
          'sec-fetch-site': 'cross-site',
          'sec-fetch-mode': 'no-cors',
          'sec-fetch-dest': 'video',
        },
      }),
      token,
    )

    expect(response.status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('streamResponse headers', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('redirects plain file streams so the browser reads upstream ranges directly', async () => {
    const response = await call(SEEK, {})

    expect(fetch).not.toHaveBeenCalled()
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('https://cdn.example.com/video.mp4')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  })

  test('proxies plain file streams that need a dedicated upstream referer', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(206, {
        'content-type': 'video/mp4',
        'content-length': '100',
        'content-range': 'bytes 100-199/1000',
        'accept-ranges': 'bytes',
      }),
    )

    const response = await call(SEEK, {}, 'https://cdn.vidcache.net/video.mp4')

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 100-199/1000')
  })

  test('proxies plain file streams when the token carries upstream headers', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(206, {
        'content-type': 'video/mp4',
        'content-length': '100',
        'content-range': 'bytes 100-199/1000',
        'accept-ranges': 'bytes',
      }),
    )

    const response = await call()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 100-199/1000')
  })

  test('bounds an open-ended range from zero so upstream answers a partial response', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(206, { 'content-type': 'video/mp4', 'content-range': 'bytes 0-8388607/1000', 'content-length': '100' }),
    )

    await call({ range: 'bytes=0-' })

    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers.Range).toBe('bytes=0-8388607')
  })

  test('bounds an open-ended range that does not start at zero', async () => {
    vi.mocked(fetch).mockResolvedValue(upstream(206, { 'content-type': 'video/mp4', 'content-range': 'bytes 100-8388707/10000000' }))

    await call({ range: 'bytes=100-' })

    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers.Range).toBe('bytes=100-8388707')
  })

  test('keeps a single copy of every range header on 206', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(206, {
        'content-type': 'video/mp4',
        'content-length': '100',
        'content-range': 'bytes 100-199/1000',
        'accept-ranges': 'bytes',
      }),
    )

    const response = await call(SEEK, UPSTREAM_HEADERS)

    expect(response.status).toBe(206)
    expect(new Set(headerNames(response)).size).toBe(headerNames(response).length)
    expect(response.headers.get('content-range')).toBe('bytes 100-199/1000')
    expect(response.headers.get('content-length')).toBe('100')
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })

  test('drops content-range when the upstream answers 200', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(200, {
        'content-type': 'video/mp4',
        'content-length': '100',
        'content-range': 'bytes 0-99/1000',
      }),
    )

    const response = await call({}, UPSTREAM_HEADERS, 'https://cdn.example.com/video.bin')

    expect(response.status).toBe(200)
    expect(response.headers.get('content-range')).toBeNull()
    expect(response.headers.get('content-length')).toBe('100')
  })

  test('bounds a media request without a range instead of proxying the whole file', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      upstream(206, {
        'content-type': 'video/mp4',
        'content-range': 'bytes 0-8388607/100000000',
        'content-length': '8388608',
      }),
    )

    const response = await call({})

    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers.Range).toBe('bytes=0-8388607')
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-8388607/100000000')
  })

  test('trims a partial response that spans more than one window', async () => {
    const span = 9 * 1024 * 1024
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(new Uint8Array(span), {
        status: 206,
        headers: {
          'content-type': 'video/mp4',
          'content-range': `bytes 0-${span - 1}/10000000`,
          'content-length': String(span),
        },
      }),
    )

    const response = await call({ range: `bytes=0-${span - 1}` })

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-8388607/10000000')
    expect(response.headers.get('content-length')).toBe('8388608')
    expect((await response.arrayBuffer()).byteLength).toBe(8 * 1024 * 1024)
  })

  test('turns a full upstream response into a partial one for a range request', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(new Uint8Array(300), { status: 200, headers: { 'content-type': 'video/mp4' } }))
      .mockResolvedValueOnce(upstream(200, { 'content-length': '1000' }))

    const response = await call({ range: 'bytes=100-199' })

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 100-199/1000')
    expect(response.headers.get('content-length')).toBe('100')
    expect((await response.arrayBuffer()).byteLength).toBe(100)
  })

  test('bounds a synthesized partial response to the file size', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(upstream(200, { 'content-type': 'video/mp4' }))
      .mockResolvedValueOnce(upstream(200, { 'content-length': '50' }))

    const response = await call({ range: 'bytes=0-' })

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-49/50')
  })

  test('skips the media cache for ranged requests', async () => {
    const match = vi.fn(async () => undefined)
    vi.stubGlobal('fetch', vi.fn(async () => upstream(206, { 'content-type': 'video/mp4', 'content-length': '100', 'content-range': 'bytes 100-199/1000' })))
    vi.stubGlobal('caches', { default: { match, put: vi.fn(async () => {}) } })

    await call()

    expect(match).not.toHaveBeenCalled()
  })

  test('does not cache partial responses', async () => {
    const put = vi.fn(async () => {})
    vi.stubGlobal('fetch', vi.fn(async () => upstream(206, { 'content-type': 'video/mp4', 'content-length': '100', 'content-range': 'bytes 100-199/1000' })))
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => undefined), put } })

    await call()

    expect(put).not.toHaveBeenCalled()
  })

  test('caches full responses', async () => {
    const put = vi.fn(async () => {})
    vi.stubGlobal('fetch', vi.fn(async () => upstream(200, { 'content-type': 'video/mp4', 'content-length': '100' })))
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => undefined), put } })

    await call({}, undefined, 'https://cdn.example.com/video.bin')

    expect(put).toHaveBeenCalledTimes(1)
  })

  test('serves a cache hit without duplicating stored headers', async () => {
    const stored = upstream(200, {
      'content-type': 'video/mp4',
      'content-length': '100',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=600',
    })
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => stored.clone()), put: vi.fn() } })

    const response = await call({}, undefined, 'https://cdn.example.com/video.bin')

    expect(fetch).not.toHaveBeenCalled()
    expect(new Set(headerNames(response)).size).toBe(headerNames(response).length)
    expect(response.headers.get('content-length')).toBe('100')
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })

  test('rejects a range when the upstream size cannot be determined', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(upstream(200, { 'content-type': 'video/mp4' }))
      .mockResolvedValueOnce(upstream(200, {}))
      .mockResolvedValueOnce(upstream(200, {}))

    const response = await call(SEEK, UPSTREAM_HEADERS)

    expect(response.status).toBe(502)
    expect(response.headers.get('content-range')).toBeNull()
  })

  test('answers an upstream failure without a stale content-range', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(null as unknown as Response)

    const response = await call(SEEK, UPSTREAM_HEADERS)

    expect(response.status).toBe(502)
    expect(response.headers.get('content-range')).toBeNull()
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
