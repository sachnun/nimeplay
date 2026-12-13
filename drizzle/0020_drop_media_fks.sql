ALTER TABLE "anime" DROP CONSTRAINT "anime_poster_key_media_key_fk";
--> statement-breakpoint
ALTER TABLE "characters" DROP CONSTRAINT "characters_image_key_media_key_fk";
--> statement-breakpoint
ALTER TABLE "characters" DROP CONSTRAINT "characters_voice_actor_key_media_key_fk";
