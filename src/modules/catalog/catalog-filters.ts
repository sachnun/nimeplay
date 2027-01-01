import { and, eq, or, type SQL, sql } from 'drizzle-orm'
import { anime } from '@/server/db/schema'
import { BLOCKED_GENRE_SLUGS } from './catalog-constants'

const BLOCKED_GENRE_SLUGS_SQL = sql.join(
  BLOCKED_GENRE_SLUGS.map(slug => sql`${slug}`),
  sql`, `,
)

const RECENT_EPISODE_SQL = sql`now() - interval '7 days'`

export function playableEpisodeExists(id: SQL): SQL {
  return sql`exists (select 1 from episodes e join anime_sources s on s.id = e.source_id where s.anime_id = ${id})`
}

export function notBlockedGenre(id: SQL): SQL {
  return sql`not exists (select 1 from anime_genres ag join genres g on g.id = ag.genre_id where ag.anime_id = ${id} and g.slug in (${BLOCKED_GENRE_SLUGS_SQL}))`
}

export function catalogReady(table: SQL): SQL {
  return sql`${table}.mal_id is not null
    and ${table}.status is distinct from 'UPCOMING'
    and ${playableEpisodeExists(sql`${table}.id`)}
    and ${notBlockedGenre(sql`${table}.id`)}
    and (${table}.status is distinct from 'COMPLETED'
      or (${table}.extra ->> 'episodeTotal') is null
      or ${table}.episode_count >= (${table}.extra ->> 'episodeTotal')::int)`
}

export const CATALOG_READY = catalogReady(sql`"anime"`)

export function statusCondition(status: 'ONGOING' | 'COMPLETED') {
  return status === 'COMPLETED'
    ? eq(anime.status, 'COMPLETED')
    : or(
        eq(anime.status, 'ONGOING'),
        and(
          sql`${anime.status} is distinct from 'COMPLETED'`,
          sql`${anime.latestEpisodeAt} >= ${RECENT_EPISODE_SQL}`,
        ),
      )
}

export const SEASON_RANK = sql`case
  when ${anime.season} = 'winter' then 1
  when ${anime.season} = 'spring' then 2
  when ${anime.season} = 'summer' then 3
  when ${anime.season} = 'fall' then 4
  else 0 end`
