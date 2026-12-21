import { AwsClient } from 'aws4fetch'
import { MEDIA_BUCKET, getObjectStoreConfig } from '@/modules/media/object-store-config'
import { envValue } from '@/server/env'
import { MEDIA_FETCH_TIMEOUT_MS } from '@/server/config'

const KEY_BYTES = 16

type MediaType = 'posters' | 'characters' | 'voiceactors'

let s3: AwsClient | null = null
let base: string | null = null
let configWarned = false

function mediaClient(): AwsClient | null {
  if (s3) return s3
  let config: ReturnType<typeof getObjectStoreConfig>
  try {
    config = getObjectStoreConfig()
  } catch (error) {
    if (!configWarned) {
      configWarned = true
      console.error('[media] configuration incomplete:', error instanceof Error ? error.message : error)
    }
    return null
  }
  base = `${config.endpoint.replace(/\/$/, '')}/${config.bucket}`
  s3 = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region || 'us-east-1',
    service: 's3',
  })
  return s3
}

export function isValidMediaKey(key: string): boolean {
  if (!key || key.includes('..')) return false
  return /^(posters|characters|voiceactors)\/[a-zA-Z0-9_/.-]+$/i.test(key)
}

function publicMediaBase(): string | null {
  const endpoint = envValue('AWS_ENDPOINT_URL_S3').replace(/\/+$/, '')
  if (!endpoint) return null
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return `${endpoint}/${MEDIA_BUCKET}`
  } catch {
    return null
  }
}

const LOCAL_PLACEHOLDERS: Record<string, string> = {
  posters: '/placeholder/poster.webp',
  characters: '/placeholder/square.webp',
  voiceactors: '/placeholder/square.webp',
}

function isLocalEndpoint(endpoint: string): boolean {
  try {
    const { hostname } = new URL(endpoint)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0'
  } catch {
    return false
  }
}

function normalizedMediaKey(value: string): string | null {
  if (/^(posters|characters|voiceactors)\//.test(value)) return value
  if (value.startsWith('/media/')) return value.slice('/media/'.length)
  return null
}

function mediaUrl(url: string | null | undefined): string {
  if (!url) return ''
  const bucketBase = publicMediaBase()
  if (bucketBase && url.startsWith(`${bucketBase}/`)) return url
  const key = normalizedMediaKey(url)
  if (!key) return url
  const endpoint = envValue('AWS_ENDPOINT_URL_S3')
  if (endpoint && isLocalEndpoint(endpoint)) {
    return LOCAL_PLACEHOLDERS[key.split('/')[0]] ?? ''
  }
  return bucketBase ? `${bucketBase}/${key}` : ''
}

export function posterSrc(value: string | null | undefined): string {
  return mediaUrl(value)
}

export interface MediaRef {
  key: string
  sourceUrl: string
}

function randomKey(type: MediaType): string {
  const bytes = new Uint8Array(KEY_BYTES)
  crypto.getRandomValues(bytes)
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return `${type}/${hex}.webp`
}

export function mediaRef(url: string | null | undefined, type: MediaType): MediaRef | null {
  if (!url || !/^https?:\/\//.test(url)) return null
  return { key: randomKey(type), sourceUrl: url }
}

export async function putMedia(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
  const client = mediaClient()
  const url = base ? `${base}/${key}` : null
  if (!client || !url) return
  await client.fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
    body: data,
    signal: AbortSignal.timeout(MEDIA_FETCH_TIMEOUT_MS),
  })
}
