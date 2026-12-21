import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { clearGphotoTokenCache } from './auth'
import { decodeCommitMediaKey, decodeHashLookupMediaKey } from './api'
import { uploadVideoFile } from './upload'
import { Writer } from './protobuf'

const AUTH = 'androidId=android-1&Email=user@example.com&Token=master-token'

const FIND_HASH_URL = 'https://photosdata-pa.googleapis.com/6439526531001121323/5084965799730810217'
const COMMIT_URL = 'https://photosdata-pa.googleapis.com/6439526531001121323/16538846908252377752'
const UPLOAD_BASE = 'https://photos.googleapis.com/data/upload/uploadmedia/interactive'

function hashLookupResponse(mediaKey: string): Uint8Array {
  const level3 = new Writer().string(1, mediaKey).finish()
  const level2 = new Writer().message(2, level3).finish()
  const outer = new Writer().message(2, level2).finish()
  return new Writer().message(1, outer).finish()
}

function commitResponse(mediaKey: string): Uint8Array {
  const level3 = new Writer().string(1, mediaKey).finish()
  const level1 = new Writer().message(3, level3).finish()
  return new Writer().message(1, level1).finish()
}

describe('gphoto protobuf responses', () => {
  test('decodes hash lookup and commit responses', () => {
    expect(decodeHashLookupMediaKey(hashLookupResponse('media-hash'))).toBe('media-hash')
    expect(decodeHashLookupMediaKey(new Uint8Array())).toBeNull()
    expect(decodeCommitMediaKey(commitResponse('media-commit'))).toBe('media-commit')
    expect(() => decodeCommitMediaKey(new Uint8Array())).toThrow('empty response')
  })
})

describe('uploadVideoFile', () => {
  let dir = ''

  beforeEach(async () => {
    clearGphotoTokenCache()
    dir = await mkdtemp(join(tmpdir(), 'nimeplay-upload-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  test('reuses an existing remote media key matching the sha1', async () => {
    const path = join(dir, 'video.mp4')
    await writeFile(path, 'video-bytes')
    const fetchFn = vi.fn<typeof fetch>(async input => {
      const url = String(input)
      if (url === 'https://android.googleapis.com/auth') {
        return new Response('Auth=ya29.token\nExpiry=9999999999\n', { status: 200 })
      }
      if (url === FIND_HASH_URL) {
        return new Response(hashLookupResponse('existing-key') as unknown as BodyInit, { status: 200 })
      }
      throw new Error(`unexpected request ${url}`)
    })

    const result = await uploadVideoFile(path, { authData: AUTH, fileName: 'episode.mp4', fetchFn })

    expect(result.mediaKey).toBe('existing-key')
    expect(result.skipped).toBe(true)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  test('uploads and commits a new video with dedupe hash headers', async () => {
    const path = join(dir, 'video.mp4')
    const content = 'new-video-bytes'
    await writeFile(path, content)
    const expectedHash = createHash('sha1').update(content).digest('base64')
    const calls: { url: string; init?: RequestInit }[] = []
    const fetchFn = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      calls.push({ url, init })
      if (url === 'https://android.googleapis.com/auth') {
        return new Response('Auth=ya29.token\nExpiry=9999999999\n', { status: 200 })
      }
      if (url === FIND_HASH_URL) return new Response(new Uint8Array(), { status: 200 })
      if (url === UPLOAD_BASE) {
        return new Response(null, { status: 200, headers: { 'x-guploader-uploadid': 'upload-1' } })
      }
      if (url === `${UPLOAD_BASE}?upload_id=upload-1`) {
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 })
      }
      if (url === COMMIT_URL) {
        return new Response(commitResponse('new-key') as unknown as BodyInit, { status: 200 })
      }
      throw new Error(`unexpected request ${url}`)
    })

    const result = await uploadVideoFile(path, { authData: AUTH, fileName: 'episode.mp4', fetchFn })

    expect(result.mediaKey).toBe('new-key')
    expect(result.skipped).toBe(false)
    expect(result.size).toBe(Buffer.byteLength(content))

    const tokenCall = calls.find(call => call.url === UPLOAD_BASE)
    const tokenHeaders = new Headers(tokenCall?.init?.headers)
    expect(tokenHeaders.get('x-goog-hash')).toBe(`sha1=${expectedHash}`)
    expect(tokenHeaders.get('authorization')).toBe('Bearer ya29.token')

    const uploadCall = calls.find(call => call.url.includes('upload_id=upload-1'))
    expect(new Headers(uploadCall?.init?.headers).get('authorization')).toBe('Bearer ya29.token')
    expect(uploadCall?.init?.method).toBe('PUT')

    const commitCall = calls.find(call => call.url === COMMIT_URL)
    expect(commitCall?.init?.method).toBe('POST')
    expect(commitCall?.url.startsWith('https://photosdata-pa.googleapis.com/')).toBe(true)
  })
})
