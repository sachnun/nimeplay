import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const envState = vi.hoisted(() => ({
  env: { GPHOTO_AUTH_DATA: 'androidId=android-1&Email=user@example.com&Token=master-token' } as Record<
    string,
    string
  >,
}))

vi.mock('cloudflare:workers', () => ({
  env: envState.env,
}))

const { clearGphotoTokenCache } = await import('@/modules/gphoto/auth')
const { gphotoPlayPath } = await import('./playback')

function authResponse(token: string): Response {
  return new Response(`Auth=${token}\nExpiry=9999999999\n`, { status: 200 })
}

describe('gphotoPlayPath', () => {
  beforeEach(() => {
    clearGphotoTokenCache()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('returns the googlevideo url directly instead of a worker stream path', async () => {
    const target = 'https://lh3.googleusercontent.com/p/media-key-123=iv4-m37'
    const direct = 'https://rr1---sn.googlevideo.com/videoplayback?id=1&expire=9999999999'
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
      if (url === target) return new Response(null, { status: 302, headers: { location: direct } })
      throw new Error(`unexpected request ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(gphotoPlayPath('media-key-123', 4, 1080)).resolves.toBe(direct)

    const targetCall = fetchMock.mock.calls.find(call => String(call[0]) === target)
    expect(targetCall).toBeDefined()
    const headers = new Headers(targetCall?.[1]?.headers)
    expect(headers.get('authorization')).toBe('Bearer ya29.token')
    expect(targetCall?.[1]?.redirect).toBe('manual')
  })

  test('falls back to a stream token when the direct redirect cannot be resolved', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async input => {
        if (String(input) === 'https://android.googleapis.com/auth') return authResponse('ya29.token')
        return new Response('denied', { status: 403 })
      }),
    )

    await expect(gphotoPlayPath('media-key-123', 4, 1080)).resolves.toMatch(
      /^\/media\/stream\/[A-Za-z0-9_-]+\.mp4$/,
    )
  })
})
