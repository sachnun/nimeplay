import handler from 'vinext/server/fetch-handler'
import { dispatchCatalogCron, type CronTriggerEnv } from '@/server/cron-trigger'

interface ScheduledController {
  scheduledTime: number
  cron: string
  noRetry(): void
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}

const worker = handler as {
  fetch: (request: Request, env: unknown, ctx: ExecutionContext) => Response | Promise<Response>
  __ensureInstrumentation?: (ctx: ExecutionContext) => Promise<void>
}

export default {
  ...worker,
  scheduled(_controller: ScheduledController, env: CronTriggerEnv, ctx: ExecutionContext): void {
    ctx.waitUntil(dispatchCatalogCron(env))
  },
}
