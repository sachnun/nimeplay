import { Cause, Clock, Effect } from 'effect'
import { NodeRuntime } from '@effect/platform-node'
import { runCatalog } from './jobs'
import { createNodeDatabase } from './node-db'
import { setNodeDatabase } from '#lib/server/utils/db'
import { enableProxy } from '#lib/server/utils/media/proxy'
import { NetStatsService } from '#lib/server/utils/net/stats'
import { AppLayer } from '#lib/server/utils/runtime'

const POOL_MAX = 32

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is not set')

const database = createNodeDatabase(databaseUrl, POOL_MAX)
setNodeDatabase(database.db)
enableProxy()

const program = Effect.gen(function* () {
  const stats = yield* NetStatsService
  const startedAt = yield* Clock.currentTimeMillis
  yield* Effect.logInfo('[run] start', { sha: process.env.GITHUB_SHA?.slice(0, 7) ?? 'local' })
  yield* runCatalog()
  yield* Effect.logInfo('[run] net', yield* stats.stats)
  yield* Effect.logInfo('[run] done', { ms: (yield* Clock.currentTimeMillis) - startedAt })
}).pipe(
  Effect.provide(AppLayer),
  Effect.tapCause(cause =>
    Effect.sync(() => {
      console.error('[run] fatal', Cause.pretty(cause))
    }),
  ),
  Effect.ensuring(
    Effect.sync(() => {
      void database.close().catch(() => {})
    }),
  ),
)

NodeRuntime.runMain(program, { disableErrorReporting: true })
