import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  clearGphotoTokenCache,
  getGphotoAccessToken,
  parseGphotoAuthData,
  refreshGphotoAccessToken,
  requestGphotoAccessToken,
} from './auth'

const AUTH =
  'androidId=android-1&Email=user@example.com&Token=master-token&lang=id_ID&device_country=id'

beforeEach(() => {
  clearGphotoTokenCache()
})

describe('gphoto auth', () => {
  test('parses required fields and applies defaults', () => {
    const parsed = parseGphotoAuthData(AUTH)
    expect(parsed.androidId).toBe('android-1')
    expect(parsed.email).toBe('user@example.com')
    expect(parsed.token).toBe('master-token')
    expect(parsed.lang).toBe('id_ID')
    expect(parsed.deviceCountry).toBe('id')
    expect(parsed.app).toBe('com.google.android.apps.photos')
  })

  test('rejects incomplete auth data', () => {
    expect(() => parseGphotoAuthData('Email=user@example.com&Token=abc')).toThrow('androidId')
  })

  test('requests a combined-scope bearer token', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('Auth=ya29.access\nExpiry=2000000000\ngrantedScopes=all\n', { status: 200 }),
    )
    const token = await requestGphotoAccessToken(parseGphotoAuthData(AUTH), {
      fetchFn,
      nowSeconds: 100,
    })

    expect(token.value).toBe('ya29.access')
    expect(token.expiresAt).toBe(2_000_000_000)
    expect(token.scopes).toBe('all')
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe('https://android.googleapis.com/auth')
    expect(init?.method).toBe('POST')
    const form = new URLSearchParams(String(init?.body))
    expect(form.get('service')).toBe(
      'oauth2:openid https://www.googleapis.com/auth/mobileapps.native https://www.googleapis.com/auth/photos.native',
    )
    expect(form.get('Token')).toBe('master-token')
  })

  test('caches access tokens and refreshes them on demand', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Auth=first\nExpiry=5000\n', { status: 200 }))
      .mockResolvedValueOnce(new Response('Auth=second\nExpiry=5000\n', { status: 200 }))

    expect((await getGphotoAccessToken(AUTH, { fetchFn, nowSeconds: 100 })).value).toBe('first')
    expect((await getGphotoAccessToken(AUTH, { fetchFn, nowSeconds: 200 })).value).toBe('first')
    expect(fetchFn).toHaveBeenCalledTimes(1)

    expect((await refreshGphotoAccessToken(AUTH, { fetchFn, nowSeconds: 300 })).value).toBe('second')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  test('rejects a response without an access token', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('Error=Denied', { status: 200 }))
    await expect(parseToken(fetchFn)).rejects.toThrow('gphoto auth rejected')
  })
})

async function parseToken(fetchFn: typeof fetch) {
  return requestGphotoAccessToken(parseGphotoAuthData(AUTH), { fetchFn, nowSeconds: 100 })
}
