import { bigint, index, integer, pgTable, primaryKey, timestamp } from 'drizzle-orm/pg-core'
import { anime } from './anime'
import { genres } from './genres'

export const animeGenres = pgTable(
  'anime_genres',
  {
    animeId: bigint('anime_id', { mode: 'number' })
      .notNull()
      .references(() => anime.id, { onDelete: 'cascade' }),
    genreId: integer('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    primaryKey({ columns: [table.animeId, table.genreId] }),
    index('anime_genres_genre_id_idx').on(table.genreId),
  ],
)

