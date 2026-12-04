import { beforeEach, describe, expect, test } from 'bun:test'
import { clearStreamLinks, recallStreamLink, rememberStreamLink } from './stream-links'

const global = globalThis as { caches?: unknown }
const originalCaches = global.caches

function stubCache(): Map<string, unknown> {
  const store = new Map<string, unknown>()
  global.caches = {
    default: {
      match: async (request: Request) => {
        const entry = store.get(new URL(request.url).pathname.slice(1))
        return entry ? Response.json(entry) : undefined
      },
      put: async (request: Request, response: Response) => {
        store.set(new URL(request.url).pathname.slice(1), await response.json())
      },
    },
  }
  return store
}

beforeEach(() => {
  clearStreamLinks()
  global.caches = originalCaches
})

describe('stream links', () => {
  test('remembers a link in memory', async () => {
    const id = await rememberStreamLink('https://cdn.example/v.mp4')
    expect(await recallStreamLink(id)).toMatchObject({ url: 'https://cdn.example/v.mp4' })
  })

  test('falls through to the shared cache after a cold start', async () => {
    stubCache()
    const id = await rememberStreamLink('https://cdn.example/v.mp4')
    clearStreamLinks()
    expect(await recallStreamLink(id)).toMatchObject({ url: 'https://cdn.example/v.mp4' })
  })

  test('forgets expired and unknown links', async () => {
    const id = await rememberStreamLink('https://cdn.example/v.mp4', undefined, undefined, 1)
    await Bun.sleep(5)
    expect(await recallStreamLink(id)).toBeNull()
    expect(await recallStreamLink('aB3xY9kQ2p')).toBeNull()
  })
})
