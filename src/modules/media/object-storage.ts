import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { MEDIA_BUCKET, MEDIA_PUBLIC_URL, getMediaUploadConfig } from '@/modules/media/object-store-config'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/shared/supabase'

const KEY_BYTES = 16

type MediaType = 'posters' | 'characters' | 'voiceactors'

let uploadClient: SupabaseClient | null = null
let signInPromise: Promise<SupabaseClient> | null = null
let configWarned = false

async function signedUploadClient(): Promise<SupabaseClient> {
  let config: ReturnType<typeof getMediaUploadConfig>
  try {
    config = getMediaUploadConfig()
  } catch (error) {
    if (!configWarned) {
      configWarned = true
      console.error('[media] configuration incomplete:', error instanceof Error ? error.message : error)
    }
    throw error
  }

  if ('secretKey' in config) {
    uploadClient ??= createClient(SUPABASE_URL, config.secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
    return uploadClient
  }

  uploadClient ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  const { data } = await uploadClient.auth.getSession()
  const session = data.session
  const now = Math.floor(Date.now() / 1000)
  if (session && (session.expires_at ?? 0) > now + 60) return uploadClient

  if (!signInPromise) {
    const client = uploadClient
    signInPromise = (session
      ? client.auth.refreshSession()
      : client.auth.signInWithPassword({ email: config.email, password: config.password })
    )
      .then(result => {
        if (result.error) throw result.error
        return client
      })
      .finally(() => {
        signInPromise = null
      })
  }
  return signInPromise
}

export function isValidMediaKey(key: string): boolean {
  if (!key || key.includes('..')) return false
  return /^(posters|characters|voiceactors)\/[a-zA-Z0-9_/.-]+$/i.test(key)
}

function normalizedMediaKey(value: string): string | null {
  if (/^(posters|characters|voiceactors)\//.test(value)) return value
  if (value.startsWith('/media/')) return value.slice('/media/'.length)
  return null
}

function mediaUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (url.startsWith(`${MEDIA_PUBLIC_URL}/`)) return url
  const key = normalizedMediaKey(url)
  if (!key) return url
  return `${MEDIA_PUBLIC_URL}/${key}`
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
  if (!isValidMediaKey(key)) throw new Error(`Invalid media key: ${key}`)
  const client = await signedUploadClient()
  const result = await client.storage.from(MEDIA_BUCKET).upload(key, data, {
    contentType,
    cacheControl: '31536000',
    upsert: true,
  })
  if (result.error) throw result.error
}
