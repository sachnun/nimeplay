import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    env: {
      STREAM_TOKEN_SECRET: 'test-secret-value-that-is-long-enough-for-aes',
    },
  },
})
