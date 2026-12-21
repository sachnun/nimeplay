import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  buildHeaders,
  fetchWithRetry,
  needsReferer,
  parseTarget,
  upstreamTotal,
} from '@/modules/media/media-upstream'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('parseTarget', () => {
  test('accepts http and https urls', () => {
    expect(parseTarget('https://cdn.example/v.mp4')?.hostname).toBe('cdn.example')
    expect(parseTarget('http://cdn.example/v.mp4')?.protocol).toBe('http:')
  })

  test('rejects invalid and unsupported urls', () => {
    expect(parseTarget('ftp://cdn.example/v.mp4')).toBeNull()
    expect(parseTarget('file:///tmp/v.mp4')).toBeNull()
    expect(parseTarget('not a url')).toBeNull()
  })
})

describe('buildHeaders', () => {
  test('merges upstream defaults with extras and drops empty values', () => {
    const target = new URL('https://cdn.vidcache.net/video.mp4')
    const headers = buildHeaders(target, 'bytes=0-1', { 'User-Agent': '', 'X-Keep': '1' })

    expect(headers.Referer).toBe('https://www.yourupload.com/')
    expect(headers.Range).toBe('bytes=0-1')
    expect(headers['X-Keep']).toBe('1')
    expect('User-Agent' in headers).toBe(false)
  })
})

describe('fetchWithRetry', () => {
  test('returns successful and partial responses immediately', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok', { status: 206 })))

    const response = await fetchWithRetry(new URL('https://cdn.example/v.mp4'), { Referer: 'r' })

    expect(response?.status).toBe(206)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  test('retries without browser-like headers after a rejected request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('denied', { status: 403 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const headers = {
      Referer: 'r',
      'User-Agent': 'ua',
      Origin: 'o',
      Accept: 'a',
      'Accept-Language': 'en',
      Range: 'bytes=0-1',
      'X-Keep': '1',
    }

    const response = await fetchWithRetry(new URL('https://cdn.example/v.mp4'), headers)

    expect(response?.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const retryInit = fetchMock.mock.calls[1]?.[1] as { headers: Record<string, string> }
    expect(retryInit.headers).toEqual({ Range: 'bytes=0-1', 'X-Keep': '1' })
  })

  test('returns null when the request throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))

    const response = await fetchWithRetry(new URL('https://cdn.example/v.mp4'), {})

    expect(response).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('upstreamTotal', () => {
  test('uses the content length from a HEAD response', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200, headers: { 'content-length': '1234' } }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await upstreamTotal(new URL('https://cdn.example/v.mp4'), {})).toBe(1234)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('falls back to a ranged probe when HEAD has no length', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(new Uint8Array(1), {
          status: 206,
          headers: { 'content-range': 'bytes 1-1/999', 'content-length': '1' },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    expect(await upstreamTotal(new URL('https://cdn.example/v.mp4'), {})).toBe(999)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const probeInit = fetchMock.mock.calls[1]?.[1] as { headers: Record<string, string> }
    expect(probeInit.headers.Range).toBe('bytes=1-1')
  })

  test('accepts a full probe response length and rejects unknown sizes', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 200 }))
        .mockResolvedValueOnce(new Response(new Uint8Array(1), { status: 200, headers: { 'content-length': '500' } })),
    )
    expect(await upstreamTotal(new URL('https://cdn.example/v.mp4'), {})).toBe(500)

    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    expect(await upstreamTotal(new URL('https://cdn.example/v.mp4'), {})).toBeNull()
  })
})

describe('needsReferer', () => {
  test('detects hosts that require a dedicated referer', () => {
    expect(needsReferer('https://cdn.vidcache.net/v.mp4')).toBe(true)
    expect(needsReferer('https://cdn.example/v.mp4')).toBe(false)
  })
})
