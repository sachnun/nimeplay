import { afterEach, describe, expect, test, vi } from 'vitest'
import { fetchSkipTimes } from '@/modules/episodes/skip'
import type { SkipTime } from '@/shared/types/player'

const spies: { mockRestore(): void }[] = []
const captured: { url: string; init?: RequestInit } = { url: '' }

function mockFetch(handler: (url: string, init?: RequestInit) => Promise<Response>): void {
  spies.push(
    vi.spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL, init?: RequestInit) => {
      captured.url = String(input)
      captured.init = init
      return handler(String(input), init)
    }) as unknown as typeof fetch),
  )
}

afterEach(() => {
  for (const spy of spies) spy.mockRestore()
  spies.length = 0
  captured.url = ''
  captured.init = undefined
})

const opening: SkipTime = {
  interval: { startTime: 0, endTime: 90 },
  skipType: 'op',
  skipId: 'op-1',
  episodeLength: 1440,
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('fetchSkipTimes', () => {
  test('requests the aniskip intervals and returns them', async () => {
    mockFetch(async () => json({ found: true, results: [opening] }))

    expect(await fetchSkipTimes(21, 3, 1440.7)).toEqual([opening])

    const url = new URL(captured.url)
    expect(url.origin).toBe('https://api.aniskip.com')
    expect(url.pathname).toBe('/v2/skip-times/21/3')
    expect(url.searchParams.getAll('types')).toEqual(['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'])
    expect(url.searchParams.get('episodeLength')).toBe('1440')
    expect(captured.init?.method).toBeUndefined()
  })

  test('returns an empty list when no interval was found', async () => {
    mockFetch(async () => json({ found: false, results: [opening] }))
    expect(await fetchSkipTimes(21, 3, 1440)).toEqual([])
  })

  test('returns an empty list on a non ok response', async () => {
    mockFetch(async () => json({}, 503))
    expect(await fetchSkipTimes(21, 3, 1440)).toEqual([])
  })

  test('returns an empty list when the request fails', async () => {
    mockFetch(async () => {
      throw new Error('offline')
    })
    expect(await fetchSkipTimes(21, 3, 1440)).toEqual([])
  })
})
