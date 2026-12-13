DROP INDEX "anime_season_year_idx";--> statement-breakpoint
DROP INDEX "anime_sources_status_idx";--> statement-breakpoint
DROP INDEX "anime_sources_updated_at_idx";--> statement-breakpoint
ALTER TABLE "anime" ADD CONSTRAINT "anime_poster_key_media_key_fk" FOREIGN KEY ("poster_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_image_key_media_key_fk" FOREIGN KEY ("image_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_voice_actor_key_media_key_fk" FOREIGN KEY ("voice_actor_key") REFERENCES "public"."media"("key") ON DELETE set null ON UPDATE cascade;