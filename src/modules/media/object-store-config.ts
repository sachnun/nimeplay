import { requireEnv } from '@/server/env'
import { SUPABASE_URL } from '@/shared/supabase'

export const MEDIA_BUCKET = 'nimeplay'
export const MEDIA_PUBLIC_URL = `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}`

type MediaUploadConfig =
  | { secretKey: string; bucket: string }
  | { email: string; password: string; bucket: string }

export function getMediaUploadConfig(): MediaUploadConfig {
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim()
  if (secretKey) return { secretKey, bucket: MEDIA_BUCKET }
  return {
    email: requireEnv('SUPABASE_UPLOAD_EMAIL'),
    password: requireEnv('SUPABASE_UPLOAD_PASSWORD'),
    bucket: MEDIA_BUCKET,
  }
}
