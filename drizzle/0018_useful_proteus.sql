CREATE TABLE "watch_progress" (
	"user_id" text NOT NULL,
	"mal_id" integer NOT NULL,
	"episode_number" integer NOT NULL,
	"current_time" real NOT NULL,
	"duration" real NOT NULL,
	"latest_episode" integer,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "watch_progress_user_id_mal_id_episode_number_pk" PRIMARY KEY("user_id","mal_id","episode_number")
);
--> statement-breakpoint
CREATE INDEX "watch_progress_user_updated_idx" ON "watch_progress" USING btree ("user_id","updated_at");