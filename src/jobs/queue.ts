import { eq, sql } from 'drizzle-orm'
import { type JobRow, jobs } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'
import { MissingVideoError, sanitizeErrorMessage } from '@/modules/videos/errors'
import { NetError, isRetryableStatus } from '@/server/net/rate'
import {
  JOB_PERMANENT_COOLDOWN_S,
  JOB_RETRY_BASE_S,
  JOB_RETRY_CAP_S,
  JOB_RETRY_COOLDOWN_S,
  JOB_RETRY_JITTER_S,
} from './config'

export async function claim(
  worker: string,
  limit: number,
  types?: string[],
  excludeSources?: string[],
  minPriority = 0,
  animeId?: number,
): Promise<JobRow[]> {
  const typeFilter = types?.length
    ? sql` and type in (${sql.join(
        types.map(type => sql`${type}`),
        sql`, `,
      )})`
    : sql``
  const sourceFilter = excludeSources?.length
    ? sql` and coalesce(payload->>'sourceId', split_part(payload->>'slug', ':', 1), '') not in (${sql.join(
        excludeSources.map(id => sql`${id}`),
        sql`, `,
      )})`
    : sql``
  const animeFilter = animeId === undefined ? sql`` : sql` and payload->>'animeId' = ${String(animeId)}`
  const result = await db().execute(sql`
    update jobs j
    set status = 'active', locked_at = now(), locked_by = ${worker}, attempts = j.attempts + 1, updated_at = now()
    where j.id in (
      select id from jobs
      where status = 'waiting'
        and run_at <= now()
        and priority >= ${minPriority}
        ${typeFilter}
        ${sourceFilter}
        ${animeFilter}
      order by priority desc, run_at asc
      limit ${limit}
      for update skip locked
    )
    returning j.*
  `)
  return resultRows<JobRow>(result)
}

export async function heartbeat(id: number, worker: string): Promise<void> {
  await db().execute(sql`
    update jobs set locked_at = now(), updated_at = now()
    where id = ${id} and status = 'active' and locked_by = ${worker}
  `)
}

export async function complete(id: number): Promise<void> {
  await db()
    .update(jobs)
    .set({ status: 'done', lockedAt: null, lockedBy: null, lastError: null, updatedAt: new Date() })
    .where(eq(jobs.id, id))
}

type FailureKind = 'transient' | 'permanent'

export function classifyError(error: unknown): FailureKind {
  if (error instanceof MissingVideoError) return 'permanent'
  if (error instanceof NetError) return error.retryable ? 'transient' : 'permanent'
  const status = Number(String(error).match(/Failed to fetch .*?: (\d{3})\b/)?.[1])
  if (!status) return 'transient'
  if (isRetryableStatus(status)) return 'transient'
  return status >= 400 && status < 500 ? 'permanent' : 'transient'
}

export async function fail(id: number, error: unknown): Promise<void> {
  const message = sanitizeErrorMessage(error)
  const permanent = classifyError(error) === 'permanent'
  const backoff = sql`least(${JOB_RETRY_BASE_S}::double precision * power(2, greatest(attempts - 1, 0)), ${JOB_RETRY_CAP_S}::double precision) + random() * ${JOB_RETRY_JITTER_S}::double precision`
  await db().execute(sql`
    update jobs set
      status = case when ${permanent} or attempts >= max_attempts then 'dead' else 'waiting' end,
      run_at = case
        when ${permanent} then now() + make_interval(secs => ${JOB_PERMANENT_COOLDOWN_S}::double precision)
        when attempts >= max_attempts then now() + make_interval(secs => ${JOB_RETRY_COOLDOWN_S}::double precision)
        else now() + make_interval(secs => ${backoff})
      end,
      locked_at = null, locked_by = null, last_error = ${message}, updated_at = now()
    where id = ${id}
  `)
}

export async function releaseStale(staleMs: number): Promise<void> {
  await db().execute(sql`
    update jobs set status = 'waiting', locked_at = null, locked_by = null, updated_at = now()
    where status = 'active' and locked_at < now() - make_interval(secs => ${staleMs / 1000}::double precision)
  `)
}

export async function prune(doneBefore: Date, deadBefore: Date): Promise<void> {
  await db().execute(sql`
    delete from jobs
    where (status = 'done' and updated_at < ${doneBefore})
       or (status = 'dead' and updated_at < ${deadBefore})
  `)
}
