CREATE TABLE "episode_videos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"anime_id" bigint NOT NULL,
	"episode_number" integer NOT NULL,
	"episode_id" bigint,
	"status" text DEFAULT 'processing' NOT NULL,
	"gphoto_media_key" text,
	"gphoto_content_version" integer,
	"width" integer,
	"height" integer,
	"bitrate_kbps" integer,
	"duration_ms" integer,
	"size_bytes" bigint,
	"video_codec" text,
	"audio_codec" text,
	"fps" real,
	"quality_label" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"ready_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "episode_videos_status_check" CHECK ("episode_videos"."status" in ('processing', 'ready', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "episode_videos" ADD CONSTRAINT "episode_videos_anime_id_anime_id_fk" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "episode_videos" ADD CONSTRAINT "episode_videos_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "episode_videos_anime_episode_key" ON "episode_videos" USING btree ("anime_id","episode_number");--> statement-breakpoint
CREATE INDEX "episode_videos_status_idx" ON "episode_videos" USING btree ("status");