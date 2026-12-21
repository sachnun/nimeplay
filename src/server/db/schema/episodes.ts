import type { ScrapedEpisode } from '@/modules/sources/types'
import { bigint, bigserial, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { animeSources } from './anime-sources'

export const episodes = pgTable(
  'episodes',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sourceId: bigint('source_id', { mode: 'number' })
      .notNull()
      .references(() => animeSources.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    number: integer('number').notNull(),
    title: text('title').notNull(),
    releaseLabel: text('release_label'),
    cache: jsonb('cache').$type<ScrapedEpisode>(),
    cachedAt: timestamp('cached_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('episodes_source_id_number_key').on(table.sourceId, table.number),
    uniqueIndex('episodes_slug_key').on(table.slug),
  ],
)

