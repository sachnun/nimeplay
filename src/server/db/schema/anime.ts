import { sql } from 'drizzle-orm'
import { bigserial, check, index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { media } from './media'
import { tsvector } from './shared'

export const anime = pgTable(
  'anime',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    malId: integer('mal_id').notNull(),
    title: text('title'),
    posterKey: text('poster_key').references(() => media.key, { onDelete: 'set null', onUpdate: 'cascade' }),
    synopsis: text('synopsis'),
    rating: real('rating'),
    rank: integer('rank'),
    popularity: integer('popularity'),
    season: text('season'),
    year: integer('year'),
    status: text('status'),
    day: integer('day'),
    type: text('type'),
    studio: text('studio'),
    trailerId: text('trailer_id'),
    episodeCount: integer('episode_count').notNull().default(0),
    latestEpisode: integer('latest_episode'),
    latestEpisodeAt: timestamp('latest_episode_at', { withTimezone: true }),
    metadataSyncedAt: timestamp('metadata_synced_at', { withTimezone: true }),
    relationsSyncedAt: timestamp('relations_synced_at', { withTimezone: true }),
    lastNewEpisodeAt: timestamp('last_new_episode_at', { withTimezone: true }),
    searchDoc: tsvector('search_doc'),
    extra: jsonb('extra').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('anime_mal_id_key').on(table.malId),
    index('anime_latest_episode_at_idx').on(table.latestEpisodeAt),
    index('anime_status_mal_id_idx').on(table.status, table.malId),
    index('anime_title_trgm_idx').using('gin', sql`${table.title} gin_trgm_ops`),
    index('anime_search_doc_idx').using('gin', table.searchDoc),
    check('anime_status_check', sql`${table.status} in ('ONGOING', 'COMPLETED', 'UPCOMING')`),
    check('anime_type_check', sql`${table.type} in ('TV', 'ONA', 'MOVIE', 'OVA', 'TV_SHORT', 'SPECIAL', 'MUSIC')`),
    check('anime_season_check', sql`${table.season} in ('winter', 'spring', 'summer', 'fall')`),
    check('anime_day_check', sql`${table.day} between 0 and 6`),
  ],
)

