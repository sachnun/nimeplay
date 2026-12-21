import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  openDB: vi.fn(),
  failReads: false,
}))

vi.mock('idb', () => ({ openDB: mock.openDB }))

import { getAutoSkip, setAutoSkip } from '@/shared/progress-storage/prefs'

beforeEach(() => {
  mock.values.clear()
  mock.failReads = false
  mock.openDB.mockReset()
  mock.openDB.mockResolvedValue({
    get: vi.fn(async (_store: string, key: string) => {
      if (mock.failReads) throw new Error('read failed')
      return mock.values.get(key)
    }),
    put: vi.fn(async (_store: string, value: unknown, key: string) => {
      mock.values.set(key, value)
    }),
  })
  vi.stubGlobal('window', {})
  vi.stubGlobal('indexedDB', {})
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('auto skip preference', () => {
  test('defaults to false and persists boolean flags', async () => {
    expect(await getAutoSkip()).toBe(false)

    await setAutoSkip(true)
    expect(mock.values.get('autoskip')).toBe('1')
    expect(await getAutoSkip()).toBe(true)

    await setAutoSkip(false)
    expect(mock.values.get('autoskip')).toBe('0')
    expect(await getAutoSkip()).toBe(false)
  })

  test('falls back to false when storage reads fail', async () => {
    mock.failReads = true
    expect(await getAutoSkip()).toBe(false)
  })

  test('does nothing outside the browser', async () => {
    vi.stubGlobal('indexedDB', undefined)

    await expect(setAutoSkip(true)).resolves.toBeUndefined()
    expect(mock.values.get('autoskip')).toBeUndefined()
    expect(await getAutoSkip()).toBe(false)
  })
})
