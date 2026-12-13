import { index, integer, pgTable, primaryKey, real, text, timestamp } from 'drizzle-orm/pg-core'

export const watchProgress = pgTable(
  'watch_progress',
  {
    userId: text('user_id').notNull(),
    malId: integer('mal_id').notNull(),
    episodeNumber: integer('episode_number').notNull(),
    currentTime: real('current_time').notNull(),
    duration: real('duration').notNull(),
    latestEpisode: integer('latest_episode'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  table => [
    primaryKey({ columns: [table.userId, table.malId, table.episodeNumber] }),
    index('watch_progress_user_updated_idx').on(table.userId, table.updatedAt),
  ],
)
