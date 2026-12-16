import { envValue } from '@/server/env'

export const SCRAPE_TIMEOUT_MS = 8000
export const PROBE_TIMEOUT_MS = 5000
export const DB_QUERY_TIMEOUT_MS = 15_000
export const ANILIST_TIMEOUT_MS = 20_000
export const MEDIA_UPSTREAM_TIMEOUT_MS = 10_000
export const MEDIA_FETCH_TIMEOUT_MS = 15_000
export const MEGA_STREAM_TIMEOUT_MS = 20_000
export const MEDIA_WINDOW_BYTES = 8 * 1024 * 1024
export const MEGA_WINDOW_BYTES = 1024 * 1024
export const MEDIA_CACHE_MAX_BYTES = MEDIA_WINDOW_BYTES

export const NET_HOST_INTERVAL_MS: Record<string, number> = {
  'anilist.co': 700,
  'graphql.anilist.co': 700,
}

export function envInt(name: string, fallback: number): number {
  const raw = envValue(name).trim()
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback
}

export function envPositiveInt(name: string, fallback: number): number {
  const value = envInt(name, fallback)
  return value >= 1 ? value : fallback
}

export function envFlag(name: string, fallback: boolean): boolean {
  const raw = envValue(name).trim().toLowerCase()
  if (!raw) return fallback
  if (raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on') return true
  if (raw === '0' || raw === 'false' || raw === 'no' || raw === 'off') return false
  return fallback
}

export function envUrl(name: string, fallback: string): string {
  const raw = envValue(name).trim().replace(/\/+$/, '')
  return raw || fallback
}
