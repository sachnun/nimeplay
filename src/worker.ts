import { env as workerEnv } from 'cloudflare:workers'
import handler from 'vinext/server/fetch-handler'
import { dispatchCatalogCron, type CronTriggerEnv } from '@/server/cron-trigger'
import { withEdgeCache } from '@/server/edge-cache'
import {
  createDatabaseScope,
  runWithDatabaseScope,
  setRuntimeEnvSource,
  type DatabaseScope,
} from '@/server/db/client'
import { envValue } from '@/server/env'

setRuntimeEnvSource(() => workerEnv)

interface ScheduledController {
  scheduledTime: number
  cron: string
  noRetry(): void
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}

interface RuntimeEnv {
  HYPERDRIVE?: { connectionString?: unknown }
  DATABASE_URL?: unknown
}

const worker = handler as {
  fetch: (request: Request, env: unknown, ctx: ExecutionContext) => Response | Promise<Response>
  __ensureInstrumentation?: (ctx: ExecutionContext) => Promise<void>
}

function databaseUrl(env: unknown): string {
  const runtime = (typeof env === 'object' && env !== null ? env : {}) as RuntimeEnv
  const hyperdrive = runtime.HYPERDRIVE?.connectionString
  if (typeof hyperdrive === 'string' && hyperdrive.length > 0) return hyperdrive
  if (typeof runtime.DATABASE_URL === 'string' && runtime.DATABASE_URL.length > 0) return runtime.DATABASE_URL
  const fallback = envValue('DATABASE_URL')
  if (fallback) return fallback
  throw new Error('HYPERDRIVE binding or DATABASE_URL is not configured')
}

async function wrapResponse(response: Response, scope: DatabaseScope): Promise<Response> {
  if (!response.body) {
    await scope.close()
    return response
  }
  const reader = response.body.getReader()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await runWithDatabaseScope(scope, () => reader.read())
        if (done) {
          await scope.close()
          controller.close()
          return
        }
        controller.enqueue(value)
      } catch (error) {
        await scope.close()
        controller.error(error)
      }
    },
    async cancel(reason) {
      await runWithDatabaseScope(scope, () => reader.cancel(reason)).catch(() => undefined)
      await scope.close()
    },
  })
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
}

async function handleFetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
  const scope = createDatabaseScope(databaseUrl(env))
  try {
    return await runWithDatabaseScope(scope, async () => {
      const response = await withEdgeCache(request, ctx, () => worker.fetch(request, env, ctx))
      return wrapResponse(response, scope)
    })
  } catch (error) {
    await scope.close()
    throw error
  }
}

export default {
  ...worker,
  fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    return handleFetch(request, env, ctx)
  },
  scheduled(_controller: ScheduledController, env: CronTriggerEnv, ctx: ExecutionContext): void {
    ctx.waitUntil(dispatchCatalogCron(env))
  },
}
