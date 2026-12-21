import { afterEach, describe, expect, test, vi } from 'vitest'
import { Effect } from 'effect'
import { Http, HttpLive, fetchText, probeUrl } from '@/server/net/http'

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

describe('cloudflare proxy fallback', () => {
  test('retries a blocked scrape request through unroxy', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input)
      calls.push(url)
      if (url.startsWith('https://blocked-text.example/')) {
        return new Response('Just a moment...', { status: 403 })
      }
      return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } })
    })

    const result = await fetchText('https://blocked-text.example/api', { timeoutMs: 1000 })

    expect(result?.status).toBe(200)
    expect(result?.text).toBe('{"ok":true}')
    expect(calls).toEqual([
      'https://blocked-text.example/api',
      'https://unroxy.koyeb.app/sg/https://blocked-text.example/api',
    ])
  })

  test('retries a challenge body returned with status 200', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input)
      calls.push(url)
      if (url.startsWith('https://challenge-text.example/')) {
        return new Response('<title>Just a moment...</title>', {
          status: 200,
          headers: { 'cf-mitigated': 'challenge' },
        })
      }
      return new Response('{"ok":true}', { status: 200 })
    })

    const result = await fetchText('https://challenge-text.example/api', { timeoutMs: 1000 })

    expect(result?.text).toBe('{"ok":true}')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toBe('https://unroxy.koyeb.app/sg/https://challenge-text.example/api')
  })

  test('retries blocked html fetches through unroxy', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input)
      calls.push(url)
      if (url.startsWith('https://blocked-html.example/')) {
        return new Response('Attention Required! | Cloudflare', { status: 403 })
      }
      return new Response('<html>ok</html>', { status: 200 })
    })

    const html = await Effect.runPromise(
      Effect.gen(function* () {
        const http = yield* Http
        return yield* http.html('https://blocked-html.example/anime', 1000)
      }).pipe(Effect.provide(HttpLive)),
    )

    expect(html).toBe('<html>ok</html>')
    expect(calls).toEqual([
      'https://blocked-html.example/anime',
      'https://unroxy.koyeb.app/sg/https://blocked-html.example/anime',
    ])
  })

  test('keeps forced proxy requests on unroxy only', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      calls.push(String(input))
      return new Response('{"ok":true}', { status: 200 })
    })

    const result = await fetchText('https://forced-proxy.example/api', { timeoutMs: 1000, proxy: true })

    expect(result?.status).toBe(200)
    expect(calls).toEqual(['https://unroxy.koyeb.app/sg/https://forced-proxy.example/api'])
  })

  test('uses crawler headers when requested', async () => {
    let captured: Record<string, string> = {}
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      captured = init?.headers as Record<string, string>
      return new Response('<html>ok</html>', { status: 200 })
    })

    const html = await Effect.runPromise(
      Effect.gen(function* () {
        const http = yield* Http
        return yield* http.html('https://sokuja.example/anime', 1000, { crawler: true })
      }).pipe(Effect.provide(HttpLive)),
    )

    expect(html).toBe('<html>ok</html>')
    expect(captured['User-Agent']).toBe('Twitterbot/1.0')
    expect(captured.Accept).toContain('text/html')
  })

  test('does not treat normal pages with cloudflare scripts as blocked', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      calls.push(String(input))
      return new Response(
        '<!DOCTYPE html><html><head><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script></head><body>ok</body></html>',
        { status: 200 },
      )
    })

    const html = await Effect.runPromise(
      Effect.gen(function* () {
        const http = yield* Http
        return yield* http.html('https://normal-page.example/anime', 1000)
      }).pipe(Effect.provide(HttpLive)),
    )

    expect(html).toContain('<body>ok</body>')
    expect(calls).toEqual(['https://normal-page.example/anime'])
  })

  test('re-proxies redirect targets instead of following them directly', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input)
      calls.push(url)
      if (url === 'https://unroxy.koyeb.app/sg/https://otakudesu.blog/ongoing-anime/') {
        return new Response(null, {
          status: 301,
          headers: { location: 'https://otakudesu.show/ongoing-anime/' },
        })
      }
      if (url === 'https://unroxy.koyeb.app/sg/https://otakudesu.show/ongoing-anime/') {
        return new Response('<html>ok</html>', { status: 200 })
      }
      return new Response('blocked', { status: 403 })
    })

    const result = await fetchText('https://otakudesu.blog/ongoing-anime/', { timeoutMs: 1000, proxy: true })

    expect(result?.status).toBe(200)
    expect(result?.text).toBe('<html>ok</html>')
    expect(calls).toEqual([
      'https://unroxy.koyeb.app/sg/https://otakudesu.blog/ongoing-anime/',
      'https://unroxy.koyeb.app/sg/https://otakudesu.show/ongoing-anime/',
    ])
  })

  test('follows redirects through unroxy after a blocked direct scrape', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input)
      calls.push(url)
      if (url === 'https://otakudesu.blog/ongoing-anime/') {
        return new Response('Attention Required! | Cloudflare', { status: 403 })
      }
      if (url === 'https://unroxy.koyeb.app/sg/https://otakudesu.blog/ongoing-anime/') {
        return new Response(null, {
          status: 301,
          headers: { location: 'https://otakudesu.show/ongoing-anime/' },
        })
      }
      if (url === 'https://unroxy.koyeb.app/sg/https://otakudesu.show/ongoing-anime/') {
        return new Response('<html>ok</html>', { status: 200 })
      }
      return new Response('blocked', { status: 403 })
    })

    const result = await fetchText('https://otakudesu.blog/ongoing-anime/', { timeoutMs: 1000 })

    expect(result?.text).toBe('<html>ok</html>')
    expect(calls).toEqual([
      'https://otakudesu.blog/ongoing-anime/',
      'https://unroxy.koyeb.app/sg/https://otakudesu.blog/ongoing-anime/',
      'https://unroxy.koyeb.app/sg/https://otakudesu.show/ongoing-anime/',
    ])
  })
})
