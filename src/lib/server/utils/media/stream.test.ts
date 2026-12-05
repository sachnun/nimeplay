import { beforeEach, describe, expect, test } from 'bun:test'
import { openStreamRequest, streamPlayPath, tokenFromStreamPath } from './stream'
import { clearStreamLinks } from './stream-links'

beforeEach(() => {
  clearStreamLinks()
})

describe('streamPlayPath', () => {
  test('issues a short segment path without the upstream file name', async () => {
    const path = await streamPlayPath('https://cdn.example/hls/index-f1_003.ts')
    expect(path).toMatch(/^\/api\/stream\/[A-Za-z0-9]{10}\.ts$/)
    expect(path).not.toContain('index-f1_003')
  })

  test('keeps only the extension of the upstream file', async () => {
    expect(await streamPlayPath('https://cdn.example/v/episode-01-720p.mp4')).toMatch(/^\/api\/stream\/[A-Za-z0-9]{10}\.mp4$/)
    expect(await streamPlayPath('https://cdn.example/hls/master.m3u8')).toMatch(/^\/api\/stream\/[A-Za-z0-9]{10}\.m3u8$/)
  })

  test('resolves the path back to the upstream url', async () => {
    const path = await streamPlayPath('https://cdn.example/hls/index-f1_003.ts', { Referer: 'https://r/' }, 'mega')
    const id = tokenFromStreamPath(path.slice('/api/stream/'.length).split('/'))
    expect(await openStreamRequest(id)).toEqual({
      url: 'https://cdn.example/hls/index-f1_003.ts',
      headers: { Referer: 'https://r/' },
      megaKey: 'mega',
    })
  })

  test('rejects unknown ids', async () => {
    expect(await openStreamRequest('aB3xY9kQ2p')).toBeNull()
    expect(await openStreamRequest('not-a-token')).toBeNull()
  })
})
