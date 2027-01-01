import { describe, expect, test } from 'vitest'
import { getMediaUploadConfig } from '@/modules/media/object-store-config'

const KEYS = ['SUPABASE_UPLOAD_EMAIL', 'SUPABASE_UPLOAD_PASSWORD']

function clear(): void {
  for (const key of KEYS) delete process.env[key]
}

describe('getMediaUploadConfig', () => {
  test('fails loudly when a value is missing', () => {
    clear()
    expect(() => getMediaUploadConfig()).toThrow(/SUPABASE_UPLOAD_EMAIL is not set/)
  })

  test('reads values from the environment', () => {
    process.env.SUPABASE_UPLOAD_EMAIL = 'uploader@example.com'
    process.env.SUPABASE_UPLOAD_PASSWORD = 'secret'
    try {
      expect(getMediaUploadConfig()).toEqual({
        email: 'uploader@example.com',
        password: 'secret',
        bucket: 'nimeplay',
      })
    } finally {
      clear()
    }
  })
})
