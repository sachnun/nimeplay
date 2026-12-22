DELETE FROM "episode_videos"
WHERE "status" <> 'ready' OR "gphoto_media_key" IS NULL;--> statement-breakpoint
DELETE FROM "jobs" old
USING "jobs" newer
WHERE old."type" = 'video.ingest'
  AND old."status" IN ('done', 'dead')
  AND old."dedupe_key" IS NOT NULL
  AND newer."type" = 'video.ingest'
  AND newer."dedupe_key" = old."dedupe_key"
  AND newer."id" > old."id";--> statement-breakpoint
ALTER TABLE "episode_videos" DROP CONSTRAINT "episode_videos_status_check";--> statement-breakpoint
DROP INDEX "episode_videos_status_idx";--> statement-breakpoint
ALTER TABLE "episode_videos" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "episode_videos" DROP COLUMN "attempts";--> statement-breakpoint
ALTER TABLE "episode_videos" DROP COLUMN "last_error";--> statement-breakpoint
ALTER TABLE "episode_videos" DROP COLUMN "ready_at";