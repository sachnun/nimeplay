import { describe, expect, test } from 'vitest'
import { mediaConfig } from '@/modules/media/config'

const KEYS = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_ENDPOINT_URL_S3', 'AWS_REGION', 'MEDIA_BUCKET']

function clear(): void {
  for (const key of KEYS) delete process.env[key]
}

describe('mediaConfig', () => {
  test('fails loudly when a value is missing', () => {
    clear()
    expect(() => mediaConfig()).toThrow(/AWS_ACCESS_KEY_ID is not set/)
  })

  test('reads values from the environment', () => {
    process.env.AWS_ACCESS_KEY_ID = 'key'
    process.env.AWS_SECRET_ACCESS_KEY = 'secret'
    process.env.AWS_ENDPOINT_URL_S3 = 'https://s3.example'
    process.env.AWS_REGION = 'ap-southeast-1'
    process.env.MEDIA_BUCKET = 'bucket'
    try {
      expect(mediaConfig()).toEqual({
        accessKeyId: 'key',
        secretAccessKey: 'secret',
        endpoint: 'https://s3.example',
        region: 'ap-southeast-1',
        bucket: 'bucket',
      })
    } finally {
      clear()
    }
  })
})
