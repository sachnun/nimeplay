import { Cause, Clock, Effect, Exit } from 'effect'
import { NodeRuntime } from '@effect/platform-node'
import { createNodeDatabase } from './node-db'
import { setNodeDatabase } from '@/server/db/client'
import { enableProxy } from '@/modules/media/proxy'
import { NetStatsService } from '@/server/net/stats'
import { AppLayer } from '@/server/runtime'
import { error as logError, ok, warn } from '@/server/logger'
import {
  drainCatalogJobs,
  runCatalogBackfillSources,
  runCatalogMaintenance,
  runCatalogOngoingSync,
  runCatalogRelations,
  seedRefreshJobs,
} from '@/jobs'
import { classifyError, claim, complete, fail, heartbeat } from '@/jobs/queue'
import { getSources } from '@/modules/sources/registry'
import { runVideoIngest } from '@/modules/videos/ingest'
import { MissingVideoError, sanitizeErrorMessage } from '@/modules/videos/errors'
import {
  enqueueBacklogVideoJobs,
  enqueueFreshVideoJobs,
  FRESH_VIDEO_PRIORITY,
  pickVideoFocusAnime,
} from '@/modules/videos/queue'
import type { JobRow } from '@/server/db/schema'

// Keep 3 parallel shards within Supabase's 15-client session pooler limit.
const DEFAULT_POOL_MAX = 4
const DEFAULT_OVERALL_DEADLINE_SECONDS = 5.5 * 60 * 60
const DEFAULT_PREPARE_DEADLINE_SECONDS = 20 * 60
const DEFAULT_CATALOG_PHASE_SECONDS = 30 * 60
const HEARTBEAT_MS = 2 * 60 * 1000
const VIDEO_TYPES = ['video.ingest']

interface IngestConfig {
  role: 'prepare' | 'shard'
  shardIndex: number
  shardTotal: number
  overallDeadlineAt: number
  prepareDeadlineAt: number
  catalogDeadlineAt: number
  workers: number
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

function integer(raw: string | undefined, fallback: number): number {
  const value = Number(raw)
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0 ? value : fallback
}

function readConfig(startedAt: number): IngestConfig {
  const role = process.env.INGEST_ROLE === 'prepare' ? 'prepare' : 'shard'
  const shardTotal = Math.max(1, integer(process.env.INGEST_SHARD_TOTAL, 1))
  const shardIndex = Math.min(shardTotal - 1, integer(process.env.INGEST_SHARD_INDEX, 0))
  const overallDeadlineAt =
    startedAt + positiveNumber(process.env.INGEST_DEADLINE_SECONDS, DEFAULT_OVERALL_DEADLINE_SECONDS) * 1000
  const prepareDeadlineAt =
    startedAt + positiveNumber(process.env.INGEST_PREPARE_DEADLINE_SECONDS, DEFAULT_PREPARE_DEADLINE_SECONDS) * 1000
  const catalogDeadlineAt = Math.min(
    overallDeadlineAt,
    startedAt + positiveNumber(process.env.INGEST_CATALOG_PHASE_SECONDS, DEFAULT_CATALOG_PHASE_SECONDS) * 1000,
  )
  const workers = Math.max(1, Math.min(4, integer(process.env.INGEST_WORKERS, 2)))
  return { role, shardIndex, shardTotal, overallDeadlineAt, prepareDeadlineAt, catalogDeadlineAt, workers }
}

function payloadNumber(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : null
}

function parseVideoJob(job: JobRow): { animeId: number; episodeNumber: number; episodeId: number | null } {
  const animeId = payloadNumber(job.payload.animeId)
  const episodeNumber = payloadNumber(job.payload.episodeNumber)
  const episodeId = payloadNumber(job.payload.episodeId)
  if (animeId === null || animeId <= 0 || episodeNumber === null || episodeNumber < 0) {
    throw new Error('invalid video ingest payload')
  }
  return { animeId, episodeNumber, episodeId: episodeId !== null && episodeId > 0 ? episodeId : null }
}

async function processVideoJob(job: JobRow, worker: string): Promise<void> {
  const input = parseVideoJob(job)
  const timer = setInterval(() => {
    heartbeat(job.id, worker).catch(() => {})
  }, HEARTBEAT_MS)
  const startedAt = Date.now()
  try {
    const result = await runVideoIngest(input)
    await complete(job.id)
    ok(`[video] ready ${input.animeId}:${input.episodeNumber}`, {
      job: job.id,
      attempts: result.attempts,
      width: result.probe.width,
      height: result.probe.height,
      bitrateKbps: result.probe.bitrateKbps,
      durationMs: result.probe.durationMs,
      sizeBytes: result.probe.sizeBytes,
      videoCodec: result.probe.videoCodec,
      audioCodec: result.probe.audioCodec,
      fps: result.probe.fps,
      skipped: result.skipped,
      ms: Date.now() - startedAt,
    })
  } catch (cause) {
    const kind = classifyError(cause)
    const fields = {
      job: job.id,
      animeId: input.animeId,
      episodeNumber: input.episodeNumber,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      kind,
      ms: Date.now() - startedAt,
      error: sanitizeErrorMessage(cause),
    }
    if (cause instanceof MissingVideoError) {
      logError(`[video] missing ${input.animeId}:${input.episodeNumber} ${cause.reason}`, fields)
    } else {
      warn(`[video] fail ${input.animeId}:${input.episodeNumber}`, fields)
    }
    await fail(job.id, cause)
  } finally {
    clearInterval(timer)
  }
}

async function drainVideoJobs(options: {
  minPriority: number
  deadlineAt: number
  workers: number
  shardIndex: number
}): Promise<void> {
  const runWorker = async (index: number): Promise<void> => {
    const worker = `ingest:video:${process.pid}:${options.shardIndex}:${index}`
    let focusAnimeId: number | null = null
    while (Date.now() < options.deadlineAt) {
      if (focusAnimeId === null) {
        focusAnimeId = await pickVideoFocusAnime(options.minPriority)
        if (focusAnimeId === null) return
      }
      const claimed = await claim(worker, 1, VIDEO_TYPES, undefined, options.minPriority, focusAnimeId)
      const job = claimed[0]
      if (!job) {
        focusAnimeId = null
        continue
      }
      await processVideoJob(job, worker)
    }
  }
  await Promise.all(Array.from({ length: options.workers }, (_, index) => runWorker(index)))
}

function runPrepare(config: IngestConfig, startedAt: number) {
  return Effect.gen(function* () {
    yield* runCatalogMaintenance(startedAt)
    yield* runCatalogOngoingSync()
    yield* Effect.promise(() => seedRefreshJobs(new Date(startedAt)))
    yield* drainCatalogJobs({ minPriority: 5, deadlineAt: config.prepareDeadlineAt })
    yield* Effect.promise(() => enqueueFreshVideoJobs())
    yield* runCatalogRelations().pipe(
      Effect.catchCause(cause =>
        Effect.sync(() => warn('[ingest] relations failed', { error: Cause.pretty(cause).slice(0, 300) })),
      ),
    )
    yield* Effect.sync(() => ok('[ingest] prepare done', { ms: Date.now() - startedAt }))
  })
}

function runShard(config: IngestConfig, startedAt: number) {
  return Effect.gen(function* () {
    if (!process.env.GPHOTO_AUTH_DATA) throw new Error('GPHOTO_AUTH_DATA is not set')
    yield* Effect.promise(() =>
      drainVideoJobs({
        minPriority: FRESH_VIDEO_PRIORITY,
        deadlineAt: config.catalogDeadlineAt,
        workers: config.workers,
        shardIndex: config.shardIndex,
      }),
    )
    if (Date.now() < config.catalogDeadlineAt) {
      const sources = getSources()
      const assigned = sources
        .filter((_, index) => index % config.shardTotal === config.shardIndex)
        .map(source => source.id)
      yield* runCatalogBackfillSources(assigned, { deadlineAt: config.catalogDeadlineAt })
      yield* Effect.promise(() => seedRefreshJobs(new Date(startedAt)))
      yield* drainCatalogJobs({ minPriority: 0, deadlineAt: config.catalogDeadlineAt })
      yield* Effect.promise(() => enqueueFreshVideoJobs())
    }
    yield* Effect.promise(() => enqueueBacklogVideoJobs())
    yield* Effect.promise(() =>
      drainVideoJobs({
        minPriority: 0,
        deadlineAt: config.overallDeadlineAt,
        workers: config.workers,
        shardIndex: config.shardIndex,
      }),
    )
    yield* Effect.sync(() =>
      ok('[ingest] shard done', {
        shard: config.shardIndex,
        shards: config.shardTotal,
        ms: Date.now() - startedAt,
      }),
    )
  })
}

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is not set')

const poolMax = Math.max(1, integer(process.env.INGEST_DB_POOL_MAX, DEFAULT_POOL_MAX))
const database = createNodeDatabase(databaseUrl, poolMax)
setNodeDatabase(database.db)
enableProxy()

const startedAt = Date.now()
const config = readConfig(startedAt)

const program = Effect.gen(function* () {
  const stats = yield* NetStatsService
  yield* Effect.logInfo('[ingest] start', {
    role: config.role,
    shard: config.shardIndex,
    shards: config.shardTotal,
    sha: process.env.GITHUB_SHA?.slice(0, 7) ?? 'local',
  })
  if (config.role === 'prepare') {
    yield* runPrepare(config, startedAt)
  } else {
    yield* runShard(config, startedAt)
  }
  yield* Effect.logInfo('[ingest] net', yield* stats.stats)
  yield* Effect.logInfo('[ingest] exited', { ms: (yield* Clock.currentTimeMillis) - startedAt })
}).pipe(
  Effect.provide(AppLayer),
  Effect.tapCause(cause =>
    Effect.sync(() => {
      console.error('[ingest] fatal', Cause.pretty(cause))
    }),
  ),
  Effect.ensuring(Effect.promise(() => database.close().catch(() => undefined))),
)

NodeRuntime.runMain(program, {
  disableErrorReporting: true,
  teardown: exit => process.exit(Exit.isSuccess(exit) ? 0 : 1),
})
