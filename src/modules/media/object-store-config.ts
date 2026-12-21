import { requireEnv } from '@/server/env'

export const MEDIA_BUCKET = 'nimeplay'

interface MediaConfig {
  accessKeyId: string
  secretAccessKey: string
  endpoint: string
  region: string
  bucket: string
}

export function getObjectStoreConfig(): MediaConfig {
  return {
    accessKeyId: requireEnv('AWS_ACCESS_KEY_ID'),
    secretAccessKey: requireEnv('AWS_SECRET_ACCESS_KEY'),
    endpoint: requireEnv('AWS_ENDPOINT_URL_S3'),
    region: requireEnv('AWS_REGION'),
    bucket: MEDIA_BUCKET,
  }
}
