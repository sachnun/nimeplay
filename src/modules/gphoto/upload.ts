import { createHash } from 'node:crypto'
import { createReadStream, openAsBlob } from 'node:fs'
import { stat } from 'node:fs/promises'
import { GphotoApi } from './api'

export interface UploadVideoOptions {
  authData: string
  fileName: string
  timeoutMs?: number
  fetchFn?: typeof fetch
}

export interface UploadVideoResult {
  mediaKey: string
  skipped: boolean
  size: number
  sha1: Uint8Array
  sha1Base64: string
}

export async function sha1File(path: string): Promise<{ digest: Uint8Array; base64: string; size: number }> {
  const hash = createHash('sha1')
  let size = 0
  for await (const chunk of createReadStream(path)) {
    const bytes = chunk as Uint8Array
    hash.update(bytes)
    size += bytes.length
  }
  const digest = new Uint8Array(hash.digest())
  return { digest, base64: Buffer.from(digest).toString('base64'), size }
}

export async function uploadVideoFile(path: string, options: UploadVideoOptions): Promise<UploadVideoResult> {
  const info = await stat(path)
  if (!info.isFile() || info.size <= 0) throw new Error('upload file is empty')
  const hashed = await sha1File(path)
  const api = new GphotoApi({
    authData: options.authData,
    timeoutMs: options.timeoutMs,
    fetchFn: options.fetchFn,
  })
  const existing = await api.findRemoteMediaByHash(hashed.digest)
  if (existing) {
    return {
      mediaKey: existing,
      skipped: true,
      size: hashed.size,
      sha1: hashed.digest,
      sha1Base64: hashed.base64,
    }
  }
  const uploadToken = await api.getUploadToken(hashed.base64, hashed.size)
  const blob = await openAsBlob(path)
  const uploadResponse = await api.uploadFile(blob, uploadToken, hashed.size)
  const mediaKey = await api.commitUpload({
    uploadResponse,
    fileName: options.fileName,
    sha1: hashed.digest,
    uploadTimestamp: Math.floor(info.mtimeMs / 1000),
  })
  return {
    mediaKey,
    skipped: false,
    size: hashed.size,
    sha1: hashed.digest,
    sha1Base64: hashed.base64,
  }
}
