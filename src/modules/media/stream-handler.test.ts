import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const execution = vi.hoisted(() => ({ current: null as { waitUntil: (promise: Promise<unknown>) => void } | null }))

vi.mock('cloudflare:workers', () => ({
  env: {},
  FixedLengthStream: class {
    readable: ReadableStream<Uint8Array>
    writable: WritableStream<Uint8Array>
    constructor() {
      const stream = new TransformStream<Uint8Array, Uint8Array>()
      this.readable = stream.readable
      this.writable = stream.writable
    }
  },
}))
vi.mock('vinext/shims/request-context', () => ({ getRequestExecutionContext: () => execution.current }))

const { createStreamToken } = await import('@/modules/media/stream-token')
const { streamResponse } = await import('@/modules/media/stream-handler')

const SEEK = { range: 'bytes=100-199' }
const UPSTREAM_HEADERS = { Referer: 'https://ref.example' }

function upstream(status: number, headers: Record<string, string>): Response {
  return new Response(new Uint8Array(100), { status, headers })
}

function headerNames(response: Response): string[] {
  return [...response.headers.keys()].map(name => name.toLowerCase())
}

async function call(requestHeaders: Record<string, string> = SEEK, tokenHeaders?: Record<string, string>): Promise<Response> {
  const token = await createStreamToken('https://cdn.example.com/video.mp4', tokenHeaders)
  return streamResponse(new Request('https://nimeplay.web.id/api/stream/token.mp4', { headers: requestHeaders }), token)
}

describe('streamResponse headers', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    execution.current = null
    vi.unstubAllGlobals()
  })

  test('proxies plain file streams so the browser keeps a same-origin source', async () => {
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

  test('keeps an open-ended range that does not start at zero', async () => {
    vi.mocked(fetch).mockResolvedValue(upstream(206, { 'content-type': 'video/mp4', 'content-range': 'bytes 100-199/1000' }))

    await call({ range: 'bytes=100-' })

    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers.Range).toBe('bytes=100-')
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
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })

  test('drops content-range when the upstream answers 200', async () => {
    vi.mocked(fetch).mockResolvedValue(
      upstream(200, {
        'content-type': 'video/mp4',
        'content-length': '100',
        'content-range': 'bytes 0-99/1000',
      }),
    )

    const response = await call({}, UPSTREAM_HEADERS)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-range')).toBeNull()
    expect(response.headers.get('content-length')).toBe('100')
  })

  test('keeps a fixed length on large full media responses', async () => {
    const size = 9 * 1024 * 1024
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(new Uint8Array(size), {
        status: 200,
        headers: { 'content-type': 'video/mp4', 'content-length': String(size) },
      }),
    )

    const response = await call({})

    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe(String(size))
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect((await response.arrayBuffer()).byteLength).toBe(size)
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
    execution.current = { waitUntil: promise => void promise }
    vi.stubGlobal('fetch', vi.fn(async () => upstream(206, { 'content-type': 'video/mp4', 'content-length': '100', 'content-range': 'bytes 100-199/1000' })))
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => undefined), put } })

    await call()

    expect(put).not.toHaveBeenCalled()
  })

  test('caches full responses', async () => {
    const put = vi.fn(async () => {})
    execution.current = { waitUntil: promise => void promise }
    vi.stubGlobal('fetch', vi.fn(async () => upstream(200, { 'content-type': 'video/mp4', 'content-length': '100' })))
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => undefined), put } })

    await call({})

    expect(put).toHaveBeenCalledTimes(1)
  })

  test('serves a cache hit without duplicating stored headers', async () => {
    const stored = upstream(200, {
      'content-type': 'video/mp4',
      'content-length': '100',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=600',
      'access-control-allow-origin': '*',
    })
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => stored.clone()), put: vi.fn() } })

    const response = await call({})

    expect(fetch).not.toHaveBeenCalled()
    expect(new Set(headerNames(response)).size).toBe(headerNames(response).length)
    expect(response.headers.get('content-length')).toBe('100')
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })

  test('does not advertise a stale content-range on the 302 fallback', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(null as unknown as Response)

    const response = await call(SEEK, UPSTREAM_HEADERS)

    expect(response.status).toBe(302)
    expect(response.headers.get('content-range')).toBeNull()
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
