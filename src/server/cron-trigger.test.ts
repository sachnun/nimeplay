import { afterEach, describe, expect, test, vi } from 'vitest'
import { dispatchCatalogCron } from '@/server/cron-trigger'

const env = { GITHUB_CRON_TOKEN: 'test-token' }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('dispatchCatalogCron', () => {
  test('dispatches the ingest workflow on GitHub', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))

    expect(await dispatchCatalogCron(env, { fetchFn })).toBe(true)

    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe('https://api.github.com/repos/sachnun/nimeplay/actions/workflows/ingest.yml/dispatches')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toMatchObject({
      accept: 'application/vnd.github+json',
      authorization: 'Bearer test-token',
    })
    expect(init?.body).toBe(JSON.stringify({ ref: 'main' }))
  })

  test('returns false without fetching when the token is missing', async () => {
    const fetchFn = vi.fn<typeof fetch>()

    expect(await dispatchCatalogCron({}, { fetchFn })).toBe(false)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  test('retries transient failures and succeeds', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    expect(await dispatchCatalogCron(env, { fetchFn, attempts: 3, retryDelayMs: 0 })).toBe(true)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  test('returns false after exhausting attempts', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('forbidden', { status: 403 }))

    expect(await dispatchCatalogCron(env, { fetchFn, attempts: 2, retryDelayMs: 0 })).toBe(false)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
})
