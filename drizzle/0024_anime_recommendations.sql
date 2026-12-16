ALTER TABLE "anime_relations" DROP CONSTRAINT "anime_relations_relation_check";--> statement-breakpoint
ALTER TABLE "anime_relations" ADD CONSTRAINT "anime_relations_relation_check" CHECK ("anime_relations"."relation" in ('prequel', 'sequel', 'related', 'recommendation'));--> statement-breakpoint
UPDATE "anime" SET "relations_synced_at" = NULL;
