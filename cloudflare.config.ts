import { bindings, defineConfig, defineWorker } from 'cf/config'
import { createWorkersCacheConfig } from '@vinext/cloudflare/cache/config'

const workersCache = await createWorkersCacheConfig()

export default defineConfig({
  worker: defineWorker({
    ...workersCache,
    name: 'nimeplay',
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-12-12',
    compatibilityFlags: ['global_fetch_strictly_public'],
    placement: { mode: 'targeted', region: 'gcp:asia-southeast2' },
    domains: ['nimeplay.web.id'],
    observability: {
      enabled: true,
      logs: { enabled: true, invocationLogs: true, persist: true },
      traces: { enabled: true, persist: true },
    },
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
    },
    env: {
      ...workersCache.env,
      ASSETS: bindings.assets(),
      DATABASE_URL: bindings.secret(),
      NEON_AUTH_BASE_URL: bindings.secret(),
      NEON_AUTH_COOKIE_SECRET: bindings.secret(),
      AWS_ACCESS_KEY_ID: bindings.secret(),
      AWS_SECRET_ACCESS_KEY: bindings.secret(),
      AWS_ENDPOINT_URL_S3: bindings.secret(),
      AWS_REGION: bindings.secret(),
      STREAM_TOKEN_SECRET: bindings.secret(),
      SOURCE_REF_SECRET: bindings.secret(),
      MEDIA_BUCKET: bindings.text('nimeplay'),
      STREAM_RATE_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 600, period: 60 } }),
    },
  }),
})
