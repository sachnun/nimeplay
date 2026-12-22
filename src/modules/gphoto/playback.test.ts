import { afterEach, describe, expect, test, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({ env: {} }))

const { readStreamToken } = await import('@/modules/media/stream-token')
const { gphotoPlayPath } = await import('./playback')

describe('gphotoPlayPath', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('wraps the gphoto source url in a stream token without fetching', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)

    const path = await gphotoPlayPath('media-key-123', 4, 1080)
    const token = /^\/media\/stream\/([A-Za-z0-9_-]+)\.mp4$/.exec(path)?.[1]

    expect(token).toBeDefined()
    const link = await readStreamToken(token ?? '')
    expect(link?.url).toBe('https://lh3.googleusercontent.com/p/media-key-123=iv4-m37')
    expect(link?.gphoto).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('rejects invalid gphoto media keys', async () => {
    await expect(gphotoPlayPath('bad/key')).rejects.toThrow('invalid gphoto media key')
  })
})
