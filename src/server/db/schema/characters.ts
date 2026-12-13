import { sql } from 'drizzle-orm'
import { bigint, bigserial, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { anime } from './anime'
import { media } from './media'

export const characters = pgTable(
  'characters',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    animeId: bigint('anime_id', { mode: 'number' })
      .notNull()
      .references(() => anime.id, { onDelete: 'cascade' }),
    malId: integer('mal_id'),
    name: text('name').notNull(),
    role: text('role'),
    imageKey: text('image_key').references(() => media.key, { onDelete: 'set null', onUpdate: 'cascade' }),
    voiceActorName: text('voice_actor_name'),
    voiceActorKey: text('voice_actor_key').references(() => media.key, { onDelete: 'set null', onUpdate: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('characters_anime_id_name_key').on(table.animeId, table.name),
    index('characters_name_trgm_idx').using('gin', sql`${table.name} gin_trgm_ops`),
  ],
)

