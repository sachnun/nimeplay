export const SCRAPE_TIMEOUT_MS = 8000
export const PROBE_TIMEOUT_MS = 5000
export const DB_QUERY_TIMEOUT_MS = 15_000
export const ANILIST_TIMEOUT_MS = 20_000
export const MEDIA_UPSTREAM_TIMEOUT_MS = 10_000
export const MEDIA_FETCH_TIMEOUT_MS = 15_000
export const MEGA_STREAM_TIMEOUT_MS = 20_000
export const MEDIA_WINDOW_BYTES = 8 * 1024 * 1024
export const MEGA_WINDOW_BYTES = 1024 * 1024
export const GPHOTO_FIRST_CHUNK_BYTES = 1024 * 1024
export const GPHOTO_CHUNK_BYTES = 8 * 1024 * 1024
export const GPHOTO_CHUNK_CONCURRENCY = 3
export const GPHOTO_FREE_CHUNKS_PER_RESPONSE = 22
export const GPHOTO_SUBREQUEST_BUDGET = 50
export const MEDIA_CACHE_MAX_BYTES = MEDIA_WINDOW_BYTES

export const NET_HOST_INTERVAL_MS: Record<string, number> = {
  'anilist.co': 700,
  'graphql.anilist.co': 700,
}
