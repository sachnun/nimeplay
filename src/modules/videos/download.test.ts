import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { downloadVideo, needsCurlFallback } from './download'

const state = vi.hoisted(() => ({ execFile: vi.fn() }))
vi.mock('node:child_process', () => ({ execFile: state.execFile }))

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
    state.execFile.mockReset()
    dir = await mkdtemp(join(tmpdir(), 'nimeplay-download-'))
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    await rm(dir, { recursive: true, force: true })
  })

  test('matches curl fallback hosts', () => {
    expect(needsCurlFallback('https://storages.sokuja.uk/a.mp4')).toBe(true)
    expect(needsCurlFallback('https://cdn.sokuja.uk/a.mp4')).toBe(false)
    expect(needsCurlFallback('not a url')).toBe(false)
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

  test('downloads Cloudflare-blocked sokuja files with curl', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    state.execFile.mockImplementation(
      (
        _command: string,
        args: string[],
        _options: unknown,
        callback: (error: Error | null, result: { stdout: string; stderr: string }) => void,
      ) => {
        const outputPath = args[args.indexOf('--output') + 1] ?? ''
        void writeFile(outputPath, 'video').then(
          () => callback(null, { stdout: '', stderr: '' }),
          error => callback(error as Error, { stdout: '', stderr: '' }),
        )
      },
    )
    const url = 'https://storages.sokuja.uk/2026-fall/dark-summoner/ep-1.mp4'

    const file = await downloadVideo({ url, kind: 'file', ok: true }, dir, 0)

    expect(await readFile(file.path, 'utf8')).toBe('video')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(state.execFile).toHaveBeenCalledTimes(1)
    const [command, args] = state.execFile.mock.calls[0] ?? []
    expect(command).toBe('curl')
    expect(args).toContain('--fail')
    expect(args).toContain('--max-filesize')
    expect(args).toContain('Referer: https://storages.sokuja.uk/')
    expect(args.at(-1)).toBe(url)
  })
})
