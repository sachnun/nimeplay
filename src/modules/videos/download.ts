import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { upstreamHeadersFor } from '@/modules/extractors/hosts'
import { streamMega } from '@/modules/media/mega'
import type { DirectSource } from '@/modules/media/prepare'

const run = promisify(execFile)
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 30 * 60 * 1000
const HLS_TIMEOUT_MS = 45 * 60 * 1000
const EXTENSIONS = new Set(['mp4', 'mkv', 'webm', 'mov', 'm4v', 'ts', 'avi'])

export interface DownloadedVideo {
  path: string
  extension: string
  kind: 'hls' | 'file'
}

export function maxVideoBytes(): number {
  const raw = Number(process.env.INGEST_MAX_VIDEO_BYTES)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_BYTES
}

function extensionFor(url: string, kind: 'hls' | 'file'): string {
  if (kind === 'hls') return 'mp4'
  try {
    const ext = new URL(url).pathname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
    if (EXTENSIONS.has(ext)) return ext
  } catch {}
  return 'mp4'
}

function mergedHeaders(url: string, extra?: Record<string, string>): Record<string, string> {
  const headers = { ...upstreamHeadersFor(url), ...extra }
  for (const [key, value] of Object.entries(headers)) {
    if (!value) delete headers[key]
  }
  return headers
}

async function writeBody(body: ReadableStream<Uint8Array>, path: string, maxBytes: number): Promise<void> {
  const out = createWriteStream(path, { flags: 'wx' })
  let size = 0
  try {
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length
      if (size > maxBytes) throw new Error('video exceeds download size limit')
      if (!out.write(chunk)) await once(out, 'drain')
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())))
  } catch (error) {
    out.destroy()
    await rm(path, { force: true }).catch(() => {})
    throw error
  }
}

async function fetchToFile(
  url: string,
  headers: Record<string, string>,
  path: string,
  timeoutMs: number,
): Promise<void> {
  const response = await fetch(url, {
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {})
    throw new Error(`video download failed: HTTP ${response.status}`)
  }
  const length = Number(response.headers.get('content-length'))
  if (Number.isFinite(length) && length > maxVideoBytes()) {
    await response.body.cancel().catch(() => {})
    throw new Error('video exceeds download size limit')
  }
  await writeBody(response.body, path, maxVideoBytes())
}

async function downloadDirect(source: DirectSource, path: string): Promise<void> {
  const url = source.url ?? ''
  const headers = mergedHeaders(url, source.headers)
  try {
    await fetchToFile(url, headers, path, DOWNLOAD_TIMEOUT_MS)
  } catch (error) {
    await rm(path, { force: true }).catch(() => {})
    throw error
  }
}

async function downloadMega(source: DirectSource, path: string): Promise<void> {
  const stream = await streamMega(source.url ?? '', source.megaKey ?? '')
  await writeBody(stream.body, path, maxVideoBytes())
}

async function downloadHls(source: DirectSource, path: string): Promise<void> {
  const url = source.url ?? ''
  const headers = mergedHeaders(url, source.headers)
  const extra = Object.entries(headers)
    .filter(([key]) => !['User-Agent', 'Referer', 'Host', 'Content-Length'].includes(key))
    .map(([key, value]) => `${key}: ${value}`)
    .join('\r\n')
  const limit = maxVideoBytes()
  const baseArgs = ['-y', '-nostdin', '-hide_banner', '-loglevel', 'error']
  if (headers['User-Agent']) baseArgs.push('-user_agent', headers['User-Agent'])
  if (headers.Referer) baseArgs.push('-referer', headers.Referer)
  if (extra) baseArgs.push('-headers', `${extra}\r\n`)
  const args = [
    ...baseArgs,
    '-i',
    url,
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    '-fs',
    String(limit + 1),
    path,
  ]
  await run('ffmpeg', args, { timeout: HLS_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 })
  const info = await stat(path)
  if (info.size > limit) throw new Error('video exceeds download size limit')
}

export async function downloadVideo(
  source: DirectSource,
  dir: string,
  index: number,
): Promise<DownloadedVideo> {
  if (!source.url || !source.kind) throw new Error('candidate has no direct video source')
  const extension = extensionFor(source.url, source.kind)
  const path = join(dir, `candidate-${index}.${extension}`)
  try {
    if (source.megaKey) await downloadMega(source, path)
    else if (source.kind === 'hls') await downloadHls(source, path)
    else await downloadDirect(source, path)
  } catch (error) {
    await rm(path, { force: true }).catch(() => {})
    throw error
  }
  return { path, extension, kind: source.kind }
}
