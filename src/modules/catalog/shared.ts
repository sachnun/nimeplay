import { and, eq, or, type SQL, sql } from 'drizzle-orm'
import { anime } from '@/server/db/schema'

export const PAGE_SIZE = 48

export const BLOCKED_GENRE_SLUGS = ['hentai']

const BLOCKED_GENRE_SLUGS_SQL = sql.join(
  BLOCKED_GENRE_SLUGS.map(slug => sql`${slug}`),
  sql`, `,
)

export function playableEpisodeExists(id: SQL): SQL {
  return sql`exists (select 1 from episodes e join anime_sources s on s.id = e.source_id where s.anime_id = ${id})`
}

export function notBlockedGenre(id: SQL): SQL {
  return sql`not exists (select 1 from anime_genres ag join genres g on g.id = ag.genre_id where ag.anime_id = ${id} and g.slug in (${BLOCKED_GENRE_SLUGS_SQL}))`
}

export function catalogReady(table: SQL): SQL {
  return sql`${table}.mal_id is not null
    and ${playableEpisodeExists(sql`${table}.id`)}
    and ${notBlockedGenre(sql`${table}.id`)}
    and (${table}.status is distinct from 'COMPLETED'
      or (${table}.extra ->> 'episodeTotal') is null
      or ${table}.episode_count >= (${table}.extra ->> 'episodeTotal')::int)`
}

export const CATALOG_READY = catalogReady(sql`"anime"`)

const RECENT_EPISODE_SQL = sql`now() - interval '7 days'`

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

export function formatSeason(season: string | null, year: number | null): string {
  if (!season) return year ? String(year) : ''
  const name = season.replace(/(^|\s)\S/g, part => part.toUpperCase())
  return year ? `${name} ${year}` : name
}

const WEEK_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']

export function formatDay(day: number | null): string {
  return day != null ? (WEEK_DAYS[day] ?? '') : ''
}

export const SEASON_RANK = sql`case
  when ${anime.season} = 'winter' then 1
  when ${anime.season} = 'spring' then 2
  when ${anime.season} = 'summer' then 3
  when ${anime.season} = 'fall' then 4
  else 0 end`
