import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { downloadVideo, shouldSkipProbe } from './download'

const state = vi.hoisted(() => ({ execFile: vi.fn() }))
vi.mock('node:child_process', () => ({ execFile: state.execFile }))

const SOURCE_URL = 'https://cdn.example/episode.mp4'
const SOKUJA_URL = 'https://storages.sokuja.uk/2026-fall/dark-summoner/ep-1.mp4'

type ExecCallback = (error: Error | null, result: { stdout: string; stderr: string }) => void

function outputPath(args: string[]): string {
  const dir = args[args.indexOf('--dir') + 1] ?? ''
  const out = args[args.indexOf('--out') + 1] ?? ''
  return join(dir, out)
}

function mockAria2Success(text = 'video'): void {
  state.execFile.mockImplementation((_command: string, args: string[], _options: unknown, callback: ExecCallback) => {
    void writeFile(outputPath(args), text).then(
      () => callback(null, { stdout: '', stderr: '' }),
      error => callback(error as Error, { stdout: '', stderr: '' }),
    )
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

  test('skips the probe for sokuja storage hosts', () => {
    expect(shouldSkipProbe(SOKUJA_URL)).toBe(true)
    expect(shouldSkipProbe('https://cdn.sokuja.uk/a.mp4')).toBe(false)
    expect(shouldSkipProbe('not a url')).toBe(false)
  })

  test('downloads direct files with aria2 and mirror headers', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    mockAria2Success()

    const file = await downloadVideo({ url: SOKUJA_URL, kind: 'file', ok: true }, dir, 0)

    expect(file).toMatchObject({ extension: 'mp4', kind: 'file' })
    expect(await readFile(file.path, 'utf8')).toBe('video')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(state.execFile).toHaveBeenCalledTimes(1)
    const [command, args] = state.execFile.mock.calls[0] ?? []
    expect(command).toBe('aria2c')
    expect(args).toContain('-x')
    expect(args).toContain('8')
    expect(args).toContain('--file-allocation=none')
    expect(args).toContain(`Referer: https://storages.sokuja.uk/`)
    expect(args).toContain('User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
    expect(args.at(-1)).toBe(SOKUJA_URL)
  })

  test('fails without falling back to fetch and cleans temporary files', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    state.execFile.mockImplementation((_command: string, args: string[], _options: unknown, callback: ExecCallback) => {
      void writeFile(outputPath(args), 'partial').then(
        () => callback(new Error('aria2 failed'), { stdout: '', stderr: '' }),
        error => callback(error as Error, { stdout: '', stderr: '' }),
      )
    })

    await expect(downloadVideo({ url: SOURCE_URL, kind: 'file', ok: true }, dir, 0)).rejects.toThrow('aria2 failed')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(await readdir(dir)).toEqual([])
  })
})
