import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    env: {
      STREAM_TOKEN_SECRET: 'test-secret-value-that-is-long-enough-for-aes',
      SOURCE_REF_SECRET: 'test-source-ref-secret-long-enough-for-aes-gcm',
    },
  },
})
