import { describe, expect, test } from 'vitest'
import { gphotoPlayPath, openStreamRequest, streamPlayPath, tokenFromStreamPath } from '@/modules/media/stream'
import { createStreamToken, readStreamToken } from '@/modules/media/stream-token'

const TOKEN_PATTERN = /^\/media\/stream\/[A-Za-z0-9_-]+\.(ts|mp4|m3u8)$/

function streamToken(path: string): string {
  return tokenFromStreamPath(path.slice('/media/stream/'.length).split('/'))
}

describe('streamPlayPath', () => {
  test('issues a segment path without the upstream file name', async () => {
    const path = await streamPlayPath('https://cdn.example/hls/index-f1_003.ts')
    expect(path).toMatch(TOKEN_PATTERN)
    expect(path).not.toContain('index-f1_003')
    expect(path).not.toContain('cdn.example')
  })

  test('keeps only the extension of the upstream file', async () => {
    expect(await streamPlayPath('https://cdn.example/v/episode-01-720p.mp4')).toMatch(/\.mp4$/)
    expect(await streamPlayPath('https://cdn.example/hls/master.m3u8')).toMatch(/\.m3u8$/)
  })

  test('resolves the path back to the upstream url', async () => {
    const path = await streamPlayPath('https://cdn.example/hls/index-f1_003.ts', { Referer: 'https://r/' }, 'mega')
    expect(await openStreamRequest(streamToken(path))).toEqual({
      url: 'https://cdn.example/hls/index-f1_003.ts',
      headers: { Referer: 'https://r/' },
      megaKey: 'mega',
    })
  })

  test('rejects unknown and tampered tokens', async () => {
    const token = await createStreamToken('https://cdn.example/v.mp4')
    const tampered = `${token.slice(0, -2)}${token.endsWith('AA') ? 'BB' : 'AA'}`
    expect(await openStreamRequest('aB3xY9kQ2p')).toBeNull()
    expect(await openStreamRequest('not-a-token')).toBeNull()
    expect(await readStreamToken(tampered)).toBeNull()
  })

  test('rejects expired tokens', async () => {
    const token = await createStreamToken('https://cdn.example/v.mp4', undefined, undefined, -1000)
    expect(await readStreamToken(token)).toBeNull()
  })

  test('marks gphoto playback tokens and resolves the direct media url', async () => {
    const path = await gphotoPlayPath('media-key-123', 4, 1080)
    expect(path).toMatch(/^\/media\/stream\/[A-Za-z0-9_-]+\.mp4$/)
    expect(await openStreamRequest(streamToken(path))).toEqual({
      url: 'https://lh3.googleusercontent.com/p/media-key-123=iv4-m37',
      headers: {},
      gphoto: true,
    })
  })
})
