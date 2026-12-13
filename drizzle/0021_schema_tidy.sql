DO $do$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'episodes' AND column_name = 'release_date'
  ) THEN
    ALTER TABLE "episodes" RENAME COLUMN "release_date" TO "release_label";
  END IF;
END $do$;--> statement-breakpoint
DO $do$ BEGIN
  IF (
    SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'watch_progress' AND column_name = 'updated_at'
  ) = 'bigint' THEN
    ALTER TABLE "watch_progress" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone USING to_timestamp("updated_at" / 1000.0);
  END IF;
END $do$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION refresh_anime_search_doc() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE
  targets bigint[];
BEGIN
  IF TG_TABLE_NAME = 'anime' THEN
    targets := ARRAY[NEW.id];
  ELSIF TG_TABLE_NAME = 'genres' THEN
    SELECT array_agg(ag.anime_id) INTO targets FROM anime_genres ag WHERE ag.genre_id = NEW.id;
  ELSIF TG_OP = 'INSERT' THEN
    SELECT array_agg(DISTINCT u.anime_id) INTO targets FROM new_rows u WHERE u.anime_id IS NOT NULL;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(DISTINCT u.anime_id) INTO targets FROM old_rows u WHERE u.anime_id IS NOT NULL;
  ELSE
    SELECT array_agg(DISTINCT u.anime_id) INTO targets
    FROM (SELECT anime_id FROM new_rows UNION SELECT anime_id FROM old_rows) u
    WHERE u.anime_id IS NOT NULL;
  END IF;
  IF targets IS NULL OR cardinality(targets) = 0 THEN
    RETURN NULL;
  END IF;
  UPDATE anime a SET search_doc =
    setweight(to_tsvector('simple', coalesce(a.title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce((
      select string_agg(t.value, ' ') from jsonb_array_elements_text(a.extra -> 'titles') t(value)
    ), '')), 'A') ||
    setweight(to_tsvector('simple', concat_ws(' ', a.studio, a.type)), 'B') ||
    setweight(to_tsvector('simple', coalesce((
      select string_agg(g.name, ' ') from anime_genres ag join genres g on g.id = ag.genre_id where ag.anime_id = a.id
    ), '')), 'C') ||
    setweight(to_tsvector('simple', coalesce((
      select string_agg(ch.name || ' ' || coalesce(ch.voice_actor_name, ''), ' ') from characters ch where ch.anime_id = a.id
    ), '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(a.synopsis, '')), 'D')
  WHERE a.id = ANY(targets);
  RETURN NULL;
END
$fn$;--> statement-breakpoint
DROP TRIGGER IF EXISTS anime_search_doc_trigger ON "anime";--> statement-breakpoint
CREATE TRIGGER anime_search_doc_trigger
  AFTER INSERT OR UPDATE OF title, studio, type, synopsis, extra ON "anime"
  FOR EACH ROW EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS genres_search_doc_trigger ON "genres";--> statement-breakpoint
CREATE TRIGGER genres_search_doc_trigger
  AFTER UPDATE OF name ON "genres"
  FOR EACH ROW EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS anime_genres_search_doc_insert ON "anime_genres";--> statement-breakpoint
CREATE TRIGGER anime_genres_search_doc_insert
  AFTER INSERT ON "anime_genres"
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS anime_genres_search_doc_update ON "anime_genres";--> statement-breakpoint
CREATE TRIGGER anime_genres_search_doc_update
  AFTER UPDATE ON "anime_genres"
  REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS anime_genres_search_doc_delete ON "anime_genres";--> statement-breakpoint
CREATE TRIGGER anime_genres_search_doc_delete
  AFTER DELETE ON "anime_genres"
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS characters_search_doc_insert ON "characters";--> statement-breakpoint
CREATE TRIGGER characters_search_doc_insert
  AFTER INSERT ON "characters"
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS characters_search_doc_update ON "characters";--> statement-breakpoint
CREATE TRIGGER characters_search_doc_update
  AFTER UPDATE ON "characters"
  REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();--> statement-breakpoint
DROP TRIGGER IF EXISTS characters_search_doc_delete ON "characters";--> statement-breakpoint
CREATE TRIGGER characters_search_doc_delete
  AFTER DELETE ON "characters"
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION refresh_anime_search_doc();
