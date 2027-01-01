import { bindings, defineConfig, defineWorker, triggers } from 'cf/config'
import { createWorkersCacheConfig } from '@vinext/cloudflare/cache/config'

const workersCache = await createWorkersCacheConfig()

export default defineConfig({
  worker: defineWorker({
    ...workersCache,
    name: 'nimeplay',
    entrypoint: 'src/worker.ts',
    // 10:00 and 22:00 WIB (UTC+7)
    triggers: [triggers.scheduled({ schedule: '0 3,15 * * *' })],
    compatibilityDate: '2026-12-12',
    compatibilityFlags: ['global_fetch_strictly_public', 'nodejs_compat'],
    placement: { mode: 'targeted', region: 'gcp:asia-southeast2' },
    domains: ['nimeplay.web.id'],
    observability: {
      enabled: false,
      logs: { enabled: false, invocationLogs: false, persist: false },
      traces: { enabled: false, persist: false },
      issues: { enabled: true },
    },
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
    },
    env: {
      ...workersCache.env,
      ASSETS: bindings.assets(),
      HYPERDRIVE: bindings.hyperdrive({ id: '1d56f0bd0c1e40378f1fbbd52682901f' }),
      STREAM_TOKEN_SECRET: bindings.secret(),
      GPHOTO_AUTH_DATA: bindings.secret(),
      GITHUB_CRON_TOKEN: bindings.secret(),
      STREAM_RATE_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 600, period: 60 } }),
    },
  }),
})
