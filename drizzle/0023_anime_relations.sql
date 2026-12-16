CREATE TABLE "anime_relations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"anime_id" bigint NOT NULL,
	"related_mal_id" integer NOT NULL,
	"relation" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anime_relations_relation_check" CHECK ("anime_relations"."relation" in ('prequel', 'sequel', 'related'))
);
--> statement-breakpoint
ALTER TABLE "anime" ADD COLUMN "relations_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "anime_relations" ADD CONSTRAINT "anime_relations_anime_id_anime_id_fk" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "anime_relations_anime_id_related_mal_id_key" ON "anime_relations" USING btree ("anime_id","related_mal_id");--> statement-breakpoint
CREATE INDEX "anime_relations_related_mal_id_idx" ON "anime_relations" USING btree ("related_mal_id");--> statement-breakpoint
INSERT INTO "anime_relations" ("anime_id", "related_mal_id", "relation")
SELECT a."id", (entry->>'malId')::integer, entry->>'relation'
FROM "anime" a
CROSS JOIN LATERAL jsonb_array_elements(
	CASE WHEN jsonb_typeof(a."extra"->'relations') = 'array' THEN a."extra"->'relations' ELSE '[]'::jsonb END
) AS entry
WHERE entry->>'malId' ~ '^[0-9]+$'
	AND (entry->>'malId')::integer > 0
	AND entry->>'relation' IN ('prequel', 'sequel', 'related')
ON CONFLICT ("anime_id", "related_mal_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "anime_relations" ("anime_id", "related_mal_id", "relation")
SELECT target."id", source."mal_id",
	CASE rel."relation"
		WHEN 'prequel' THEN 'sequel'
		WHEN 'sequel' THEN 'prequel'
		ELSE 'related'
	END
FROM "anime_relations" rel
JOIN "anime" source ON source."id" = rel."anime_id"
JOIN "anime" target ON target."mal_id" = rel."related_mal_id"
WHERE target."id" <> rel."anime_id"
ON CONFLICT ("anime_id", "related_mal_id") DO NOTHING;
--> statement-breakpoint
UPDATE "anime"
SET "relations_synced_at" = COALESCE("metadata_synced_at", now())
WHERE jsonb_exists("extra", 'relations');
--> statement-breakpoint
UPDATE "anime"
SET "extra" = "extra" - 'relations'
WHERE jsonb_exists("extra", 'relations');
