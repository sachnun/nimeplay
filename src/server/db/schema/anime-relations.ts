import { sql } from 'drizzle-orm'
import { bigint, bigserial, check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { anime } from './anime'

export const animeRelations = pgTable(
  'anime_relations',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    animeId: bigint('anime_id', { mode: 'number' })
      .notNull()
      .references(() => anime.id, { onDelete: 'cascade' }),
    relatedMalId: integer('related_mal_id').notNull(),
    relation: text('relation').$type<'prequel' | 'sequel' | 'related' | 'recommendation'>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('anime_relations_anime_id_related_mal_id_key').on(table.animeId, table.relatedMalId),
    index('anime_relations_related_mal_id_idx').on(table.relatedMalId),
    check('anime_relations_relation_check', sql`${table.relation} in ('prequel', 'sequel', 'related', 'recommendation')`),
  ],
)
