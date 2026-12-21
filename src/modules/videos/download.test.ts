import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { downloadVideo } from './download'

const SOURCE_URL = 'https://cdn.example/episode.mp4'

function body(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text))
      controller.close()
    },
  })
}

describe('downloadVideo', () => {
  let dir = ''

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nimeplay-download-'))
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    await rm(dir, { recursive: true, force: true })
  })

  test('downloads directly from the mirror url', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(body('video'), {
          status: 200,
          headers: { 'content-length': '5' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const file = await downloadVideo({ url: SOURCE_URL, kind: 'file', ok: true }, dir, 0)

    expect(file).toMatchObject({ extension: 'mp4', kind: 'file' })
    expect(await readFile(file.path, 'utf8')).toBe('video')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(SOURCE_URL)
  })

  test('never proxies the mirror download when the direct download fails', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError('terminated')
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(downloadVideo({ url: SOURCE_URL, kind: 'file', ok: true }, dir, 0)).rejects.toThrow('terminated')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(SOURCE_URL)
  })
})
