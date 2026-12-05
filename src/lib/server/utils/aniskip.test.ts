import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import type { SkipTime } from '#lib/types'
import { isValidSkipInput, requestSkipTimes } from './aniskip'

const spies: { mockRestore(): void }[] = []
const captured: { url: string } = { url: '' }

function mockFetch(handler: (url: string) => Promise<Response>): void {
  spies.push(
    spyOn(globalThis, 'fetch').mockImplementation((async (url: string) => {
      captured.url = url
      return handler(url)
    }) as unknown as typeof fetch),
  )
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

afterEach(() => {
  for (const spy of spies) spy.mockRestore()
  spies.length = 0
  captured.url = ''
})

const opening: SkipTime = {
  interval: { startTime: 0, endTime: 90 },
  skipType: 'op',
  skipId: 'op-1',
  episodeLength: 1440,
}

describe('requestSkipTimes', () => {
  test('requests every skip type with the truncated episode length', async () => {
    mockFetch(async () => json({ found: true, results: [opening] }))

    expect(await requestSkipTimes(21, 3, 1440.7)).toEqual([opening])
    expect(captured.url).toContain('https://api.aniskip.com/v2/skip-times/21/3?')
    expect(captured.url).toContain('episodeLength=1440')
    for (const type of ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap']) {
      expect(captured.url).toContain(`types=${type}`)
    }
  })

  test('returns an empty list when no interval was found', async () => {
    mockFetch(async () => json({ found: false, results: [opening] }))
    expect(await requestSkipTimes(21, 3, 1440)).toEqual([])
  })

  test('returns an empty list on a non ok response', async () => {
    mockFetch(async () => json({}, 404))
    expect(await requestSkipTimes(21, 3, 1440)).toEqual([])
  })

  test('returns an empty list when the payload is not json', async () => {
    mockFetch(async () => new Response('nope', { status: 200 }))
    expect(await requestSkipTimes(21, 3, 1440)).toEqual([])
  })
})

describe('isValidSkipInput', () => {
  test('accepts positive ids and a positive length', () => {
    expect(isValidSkipInput(21, 3, 1440.7)).toBe(true)
  })

  test('rejects missing or non positive values', () => {
    expect(isValidSkipInput(0, 3, 1440)).toBe(false)
    expect(isValidSkipInput(21, 0, 1440)).toBe(false)
    expect(isValidSkipInput(21, 3, 0)).toBe(false)
    expect(isValidSkipInput(21.5, 3, 1440)).toBe(false)
  })
})
