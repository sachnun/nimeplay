import { sql } from 'drizzle-orm'
import { bigint, bigserial, check, index, integer, pgTable, real, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { anime } from './anime'
import { episodes } from './episodes'

export const episodeVideos = pgTable(
  'episode_videos',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    animeId: bigint('anime_id', { mode: 'number' })
      .notNull()
      .references(() => anime.id, { onDelete: 'cascade' }),
    episodeNumber: integer('episode_number').notNull(),
    episodeId: bigint('episode_id', { mode: 'number' }).references(() => episodes.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('processing'),
    gphotoMediaKey: text('gphoto_media_key'),
    gphotoContentVersion: integer('gphoto_content_version'),
    width: integer('width'),
    height: integer('height'),
    bitrateKbps: integer('bitrate_kbps'),
    durationMs: integer('duration_ms'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    videoCodec: text('video_codec'),
    audioCodec: text('audio_codec'),
    fps: real('fps'),
    qualityLabel: text('quality_label'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex('episode_videos_anime_episode_key').on(table.animeId, table.episodeNumber),
    index('episode_videos_status_idx').on(table.status),
    check('episode_videos_status_check', sql`${table.status} in ('processing', 'ready', 'failed')`),
  ],
)

export type EpisodeVideoRow = typeof episodeVideos.$inferSelect
