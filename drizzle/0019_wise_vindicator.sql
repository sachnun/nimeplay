ALTER TABLE "genres" DROP CONSTRAINT "genres_slug_unique";--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_poster_key_media_key_fk" FOREIGN KEY ("poster_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_image_key_media_key_fk" FOREIGN KEY ("image_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_voice_actor_key_media_key_fk" FOREIGN KEY ("voice_actor_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "genres_slug_key" ON "genres" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_status_check" CHECK ("anime"."status" in ('ONGOING', 'COMPLETED'));--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_type_check" CHECK ("anime"."type" in ('TV', 'ONA', 'MOVIE', 'OVA', 'TV_SHORT', 'SPECIAL', 'MUSIC'));--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_season_check" CHECK ("anime"."season" in ('winter', 'spring', 'summer', 'fall'));--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_day_check" CHECK ("anime"."day" between 0 and 6);--> statement-breakpoint
ALTER TABLE "anime_sources" ADD CONSTRAINT "anime_sources_status_check" CHECK ("anime_sources"."status" in ('ONGOING', 'COMPLETED'));--> statement-breakpoint
ALTER TABLE "anime_sources" ADD CONSTRAINT "anime_sources_metadata_state_check" CHECK ("anime_sources"."metadata_state" in ('unresolved', 'linked'));--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_status_check" CHECK ("jobs"."status" in ('waiting', 'active', 'done', 'dead'));