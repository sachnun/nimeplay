import { sql, type SQL } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'

export const FRESH_VIDEO_PRIORITY = 100
export const BACKLOG_VIDEO_PRIORITY = 0
export const VIDEO_JOB_MAX_ATTEMPTS = 3

const FRESH_WINDOW = sql`now() - interval '48 hours'`
const WATCH_WINDOW = sql`now() - interval '30 days'`

function freshCondition(): SQL {
  return sql`(
    (s.status = 'ONGOING' and e.created_at >= ${FRESH_WINDOW})
    or a.last_new_episode_at >= ${FRESH_WINDOW}
    or exists (
      select 1 from watch_progress wp
      where wp.mal_id = a.mal_id
        and wp.episode_number = e.number
        and wp.updated_at >= ${WATCH_WINDOW}
    )
  )`
}

function dueCondition(): SQL {
  return sql`(
    not exists (
      select 1 from episode_videos v
      where v.anime_id = s.anime_id
        and v.episode_number = e.number
        and v.gphoto_media_key is not null
    )
    and not exists (
      select 1 from jobs j
      where j.dedupe_key = 'video.ingest:' || s.anime_id || ':' || e.number
        and (
          j.status in ('active', 'done')
          or (j.status = 'dead' and j.run_at > now())
        )
    )
  )`
}

async function insertVideoJobs(priority: number, freshOnly: boolean, animeId?: number): Promise<void> {
  const fresh = freshOnly ? sql` and ${freshCondition()}` : sql``
  const anime = animeId === undefined ? sql`` : sql` and s.anime_id = ${animeId}`
  await db().execute(sql`
    insert into jobs (type, payload, dedupe_key, priority, max_attempts)
    select distinct on (s.anime_id, e.number)
      'video.ingest',
      jsonb_build_object('animeId', s.anime_id, 'episodeNumber', e.number, 'episodeId', e.id),
      'video.ingest:' || s.anime_id || ':' || e.number,
      ${priority},
      ${VIDEO_JOB_MAX_ATTEMPTS}
    from episodes e
    join anime_sources s on s.id = e.source_id
    join anime a on a.id = s.anime_id
    where s.anime_id is not null
      and e.number >= 0
      and ${dueCondition()}
      ${fresh}
      ${anime}
    order by s.anime_id, e.number, e.id
    on conflict (dedupe_key) where status in ('waiting', 'active') do update
      set priority = greatest(jobs.priority, excluded.priority)
      where jobs.status = 'waiting'
  `)
}

export async function enqueueFreshVideoJobs(): Promise<void> {
  await insertVideoJobs(FRESH_VIDEO_PRIORITY, true)
}

export async function enqueueFreshVideosForAnime(animeId: number): Promise<void> {
  await insertVideoJobs(FRESH_VIDEO_PRIORITY, true, animeId)
}

export async function enqueueBacklogVideoJobs(): Promise<void> {
  await insertVideoJobs(BACKLOG_VIDEO_PRIORITY, false)
}

export async function pickVideoFocusAnime(minPriority = 0): Promise<number | null> {
  const result = await db().execute(sql`
    with waiting as (
      select
        (payload->>'animeId')::int as anime_id,
        max(priority) as max_priority,
        count(*)::int as waiting
      from jobs
      where type = 'video.ingest'
        and status = 'waiting'
        and run_at <= now()
        and priority >= ${minPriority}
      group by 1
    )
    select
      w.anime_id,
      w.waiting,
      exists (
        select 1 from episode_videos v
        where v.anime_id = w.anime_id and v.gphoto_media_key is not null
      ) as has_ready
    from waiting w
    order by w.max_priority desc, has_ready desc, w.waiting asc, w.anime_id asc
    limit 1
  `)
  const row = resultRows<{ anime_id: number }>(result)[0]
  return row ? Number(row.anime_id) : null
}
