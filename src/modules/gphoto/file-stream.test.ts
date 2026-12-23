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
const { GphotoStreamError, streamGphotoFile } = await import('./file-stream')

const SOURCE = 'https://lh3.googleusercontent.com/p/media-key=m22'
const DIRECT = 'https://rr1---sn.googlevideo.com/videoplayback?id=1&expire=9999999999'
const SMALL = { chunkBytes: 4, chunkConcurrency: 2, chunksPerResponse: 3 }

function authResponse(token: string): Response {
  return new Response(`Auth=${token}\nExpiry=9999999999\n`, { status: 200 })
}

function makeBytes(start: number, length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => (start + index) % 251)
}

function rangeOf(init?: RequestInit): { start: number; end: number } {
  const header = new Headers(init?.headers).get('range') ?? ''
  const match = /^bytes=(\d+)-(\d+)$/i.exec(header)
  if (!match) throw new Error(`invalid range ${header}`)
  return { start: Number(match[1]), end: Number(match[2]) }
}

function chunkResponse(start: number, end: number, total: number): Response {
  const data = makeBytes(start, end - start + 1)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const pieceSize = Math.min(2, data.byteLength)
      for (let offset = 0; offset < data.byteLength; offset += pieceSize) {
        controller.enqueue(data.subarray(offset, Math.min(offset + pieceSize, data.byteLength)))
      }
      controller.close()
    },
  })
  return new Response(body, {
    status: 206,
    headers: {
      'content-type': 'video/mp4',
      'content-range': `bytes ${start}-${end}/${total}`,
      'content-length': String(data.byteLength),
    },
  })
}

function streamRequest(range?: string): Request {
  return new Request('https://nimeplay.web.id/media/stream/token.mp4', {
    headers: range ? { range } : {},
  })
}

function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function virtualFetch(
  total: number,
  onDirect?: (start: number, end: number, init?: RequestInit) => Response | Promise<Response>,
) {
  const sourceCalls: Headers[] = []
  const directCalls: { start: number; end: number; headers: Headers; signal: AbortSignal | null }[] = []
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input)
    if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
    const headers = new Headers(init?.headers)
    if (url === SOURCE) {
      sourceCalls.push(headers)
      return new Response(null, { status: 302, headers: { location: DIRECT } })
    }
    if (url === DIRECT) {
      const range = rangeOf(init)
      directCalls.push({
        ...range,
        headers,
        signal: init?.signal ?? null,
      })
      if (onDirect) return onDirect(range.start, range.end, init)
      return chunkResponse(range.start, range.end, total)
    }
    throw new Error(`unexpected request ${url}`)
  })
  return { fetchMock, sourceCalls, directCalls }
}

describe('streamGphotoFile', () => {
  beforeEach(() => {
    clearGphotoTokenCache()
    envState.env.GPHOTO_AUTH_DATA = 'androidId=android-1&Email=user@example.com&Token=master-token'
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('caps a response at the configured chunk window and uses chunk-sized upstream ranges', async () => {
    const mock = virtualFetch(20)
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-'), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-11/20')
    expect(response.headers.get('content-length')).toBe('12')
    expect(response.headers.get('content-type')).toBe('video/mp4')
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 12))

    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [0, 3],
      [4, 7],
      [8, 11],
    ])
    expect(mock.directCalls.every(call => call.end - call.start + 1 <= 4)).toBe(true)
    expect(mock.directCalls.every(call => call.headers.get('authorization') === null)).toBe(true)
    expect(mock.sourceCalls).toHaveLength(1)
    expect(mock.sourceCalls[0]?.get('authorization')).toBe('Bearer ya29.token')
    expect(mock.sourceCalls[0]?.get('range')).toBeNull()
    expect(mock.fetchMock.mock.calls.length).toBe(5)
  })

  test('uses a smaller first chunk while keeping full-sized following chunks', async () => {
    const options = { chunkBytes: 8, firstChunkBytes: 3, chunkConcurrency: 2, chunksPerResponse: 3, subrequestBudget: 20 }
    const mock = virtualFetch(30)
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-'), SOURCE, options)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-23/30')
    expect(response.headers.get('content-length')).toBe('24')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 24))
    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [0, 2],
      [3, 10],
      [11, 18],
      [19, 23],
    ])
  })

  test('uses a smaller first chunk for seek ranges', async () => {
    const options = { chunkBytes: 8, firstChunkBytes: 3, chunkConcurrency: 2, chunksPerResponse: 2, subrequestBudget: 20 }
    const mock = virtualFetch(30)
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=5-'), SOURCE, options)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 5-20/30')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(5, 16))
    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [5, 7],
      [8, 15],
      [16, 20],
    ])
  })

  test('continues a capped file with a follow-up range request', async () => {
    const mock = virtualFetch(20)
    vi.stubGlobal('fetch', mock.fetchMock)

    const first = await streamGphotoFile(streamRequest('bytes=0-'), SOURCE, SMALL)
    expect(first.headers.get('content-range')).toBe('bytes 0-11/20')
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(makeBytes(0, 12))

    const second = await streamGphotoFile(streamRequest('bytes=12-'), SOURCE, SMALL)
    expect(second.status).toBe(206)
    expect(second.headers.get('content-range')).toBe('bytes 12-19/20')
    expect(second.headers.get('content-length')).toBe('8')
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(makeBytes(12, 8))

    expect(mock.sourceCalls).toHaveLength(2)
    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [0, 3],
      [4, 7],
      [8, 11],
      [12, 15],
      [16, 19],
    ])
  })

  test('honors a seek offset and closed range end', async () => {
    const mock = virtualFetch(20)
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=5-10'), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 5-10/20')
    expect(response.headers.get('content-length')).toBe('6')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(5, 6))
    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [5, 8],
      [9, 10],
    ])
  })

  test('defaults to the first window when no range header is sent', async () => {
    const mock = virtualFetch(20)
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest(), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-11/20')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 12))
  })

  test('limits concurrent chunk fetches and preserves ordered output', async () => {
    const options = { chunkBytes: 4, chunkConcurrency: 2, chunksPerResponse: 5 }
    const pending = new Map<number, () => void>()
    const mock = virtualFetch(20, (start, end) => {
      if (start === 0) return chunkResponse(start, end, 20)
      return new Promise<Response>(resolve => {
        pending.set(start, () => resolve(chunkResponse(start, end, 20)))
      })
    })
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-'), SOURCE, options)
    expect(response.body).not.toBeNull()
    const reader = response.body?.getReader()
    expect(reader).toBeDefined()

    await flush()
    expect(mock.directCalls.map(call => call.start)).toEqual([0, 4])
    expect(pending.has(4)).toBe(true)

    pending.get(4)?.()
    pending.delete(4)
    const first = await reader?.read()
    expect(first?.done).toBe(false)
    expect(first?.value).toEqual(makeBytes(0, 4))

    await flush()
    expect(mock.directCalls.map(call => call.start)).toEqual([0, 4, 8])

    const parts: Uint8Array[] = []
    if (first?.value) parts.push(first.value)
    for (;;) {
      await flush()
      for (const [start, resolve] of pending) {
        pending.delete(start)
        resolve()
      }
      await flush()
      const read = await reader?.read()
      if (!read || read.done) break
      parts.push(read.value)
    }

    const output = new Uint8Array(20)
    let offset = 0
    for (const part of parts) {
      output.set(part, offset)
      offset += part.byteLength
    }
    expect(offset).toBe(20)
    expect(output).toEqual(makeBytes(0, 20))
    expect(mock.directCalls.map(call => call.start)).toEqual([0, 4, 8, 12, 16])
    expect(mock.directCalls.every(call => call.end - call.start + 1 <= 4)).toBe(true)
  })

  test('cancels in-flight chunk fetches when the response stream is cancelled', async () => {
    const options = { chunkBytes: 4, chunkConcurrency: 3, chunksPerResponse: 5 }
    const signals: AbortSignal[] = []
    let aborted = 0
    const mock = virtualFetch(20, (start, end, init) => {
      if (start === 0) return chunkResponse(start, end, 20)
      const signal = init?.signal ?? null
      if (signal) signals.push(signal)
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener(
          'abort',
          () => {
            aborted += 1
            reject(signal.reason ?? new Error('aborted'))
          },
          { once: true },
        )
      })
    })
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-'), SOURCE, options)
    await flush()
    expect(signals).toHaveLength(2)
    expect(mock.directCalls).toHaveLength(3)

    await response.body?.cancel('seek')
    await flush()

    expect(aborted).toBe(2)
    expect(signals.every(signal => signal.aborted)).toBe(true)
    expect(mock.directCalls).toHaveLength(3)
  })

  test('re-resolves the source once when a signed chunk url expires', async () => {
    const oldDirect = 'https://rr1---sn.googlevideo.com/videoplayback?id=old&expire=9999999999'
    const newDirect = 'https://rr1---sn.googlevideo.com/videoplayback?id=new&expire=9999999999'
    const sourceCalls: Headers[] = []
    const directCalls: string[] = []
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === SOURCE) {
        sourceCalls.push(new Headers(init?.headers))
        return new Response(null, {
          status: 302,
          headers: { location: sourceCalls.length === 1 ? oldDirect : newDirect },
        })
      }
      if (url === oldDirect || url === newDirect) {
        directCalls.push(`${url}:${new Headers(init?.headers).get('range')}`)
        if (url === oldDirect) return new Response('expired', { status: 403 })
        return chunkResponse(0, 3, 4)
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-3'), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-3/4')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 4))
    expect(sourceCalls).toHaveLength(2)
    expect(sourceCalls.every(headers => headers.get('authorization') === 'Bearer ya29.token')).toBe(true)
    expect(directCalls).toEqual([`${oldDirect}:bytes=0-3`, `${newDirect}:bytes=0-3`])
  })

  test('maps a persistently expired signed url to 403 without a second refresh', async () => {
    let sourceCalls = 0
    let directCalls = 0
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === SOURCE) {
        sourceCalls += 1
        return new Response(null, {
          status: 302,
          headers: { location: `${DIRECT}&attempt=${sourceCalls}` },
        })
      }
      if (url.startsWith(DIRECT)) {
        directCalls += 1
        return new Response('expired', { status: 403 })
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const error = await streamGphotoFile(streamRequest('bytes=0-3'), SOURCE, SMALL).catch(value => value)

    expect(error).toBeInstanceOf(GphotoStreamError)
    expect((error as InstanceType<typeof GphotoStreamError>).status).toBe(403)
    expect(sourceCalls).toBe(2)
    expect(directCalls).toBe(2)
  })

  test('retries a transient upstream failure once', async () => {
    let attempts = 0
    const mock = virtualFetch(4, (start, end) => {
      attempts += 1
      if (attempts === 1) return new Response('unavailable', { status: 503 })
      return chunkResponse(start, end, 4)
    })
    vi.stubGlobal('fetch', mock.fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-3'), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 4))
    expect(mock.directCalls.map(call => [call.start, call.end])).toEqual([
      [0, 3],
      [0, 3],
    ])
  })

  test('refreshes bearer auth when the source responds with 401', async () => {
    const direct = DIRECT
    let authCalls = 0
    const sourceTokens: (string | null)[] = []
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') {
        authCalls += 1
        return authResponse(authCalls === 1 ? 'ya29.old' : 'ya29.new')
      }
      const headers = new Headers(init?.headers)
      if (url === SOURCE) {
        const token = headers.get('authorization')
        sourceTokens.push(token)
        if (token === 'Bearer ya29.old') return new Response('unauthorized', { status: 401 })
        return new Response(null, { status: 302, headers: { location: direct } })
      }
      if (url === direct) {
        const range = rangeOf(init)
        return chunkResponse(range.start, range.end, 4)
      }
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await streamGphotoFile(streamRequest('bytes=0-3'), SOURCE, SMALL)

    expect(response.status).toBe(206)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(makeBytes(0, 4))
    expect(authCalls).toBe(2)
    expect(sourceTokens).toEqual(['Bearer ya29.old', 'Bearer ya29.new'])
  })

  test('stops before exceeding the subrequest budget', async () => {
    const mock = virtualFetch(4)
    vi.stubGlobal('fetch', mock.fetchMock)

    const error = await streamGphotoFile(streamRequest('bytes=0-3'), SOURCE, {
      ...SMALL,
      subrequestBudget: 2,
    }).catch(value => value)

    expect(error).toBeInstanceOf(GphotoStreamError)
    expect((error as InstanceType<typeof GphotoStreamError>).status).toBe(502)
    expect(mock.directCalls).toHaveLength(0)
    expect(mock.fetchMock).toHaveBeenCalledTimes(2)
  })

  test('rejects invalid ranges and upstream 416 responses', async () => {
    const invalid = await streamGphotoFile(streamRequest('bytes=10-5'), SOURCE, SMALL).catch(value => value)
    expect(invalid).toBeInstanceOf(GphotoStreamError)
    expect((invalid as InstanceType<typeof GphotoStreamError>).status).toBe(416)

    const mock = virtualFetch(10, () => new Response(null, { status: 416 }))
    vi.stubGlobal('fetch', mock.fetchMock)
    const missing = await streamGphotoFile(streamRequest('bytes=50-'), SOURCE, SMALL).catch(value => value)
    expect(missing).toBeInstanceOf(GphotoStreamError)
    expect((missing as InstanceType<typeof GphotoStreamError>).status).toBe(416)
  })
})
