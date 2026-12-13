import { sql } from 'drizzle-orm'
import { bigint, bigserial, check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { anime } from './anime'

export const animeSources = pgTable(
  'anime_sources',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    animeId: bigint('anime_id', { mode: 'number' }).references(() => anime.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    slug: text('slug').notNull(),
    status: text('status'),
    ongoingRank: integer('ongoing_rank'),
    metadataState: text('metadata_state'),
    metadataAttempts: integer('metadata_attempts').notNull().default(0),
    metadataCheckedAt: timestamp('metadata_checked_at', { withTimezone: true }),
    latestEpisodeAt: timestamp('latest_episode_at', { withTimezone: true }),
    metadataSyncedAt: timestamp('metadata_synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('anime_sources_source_slug_key').on(table.source, table.slug),
    index('anime_sources_anime_id_idx').on(table.animeId),
    index('anime_sources_metadata_state_idx').on(table.metadataState),
    check('anime_sources_status_check', sql`${table.status} in ('ONGOING', 'COMPLETED')`),
    check('anime_sources_metadata_state_check', sql`${table.metadataState} in ('unresolved', 'linked')`),
  ],
)

export type AnimeSourceRow = typeof animeSources.$inferSelect

