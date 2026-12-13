import { pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

export const media = pgTable(
  'media',
  {
    key: text('key').primaryKey(),
    sourceUrl: text('source_url').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [uniqueIndex('media_source_url_key').on(table.sourceUrl)],
)

