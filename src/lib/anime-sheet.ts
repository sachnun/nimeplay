const ANIME_SHEET_DEVICE_QUERY = '(hover: none) and (pointer: coarse)'

const ANIME_SHEET_STATE_KEY = 'animeSheet'

export const ANIME_SHEET_DETAIL_RE = /^\/anime\/\d+\/?$/

export function readSheetId(state: unknown): number {
  if (!state || typeof state !== 'object') return 0
  const id = Reflect.get(state, ANIME_SHEET_STATE_KEY)
  return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : 0
}

export function sheetHistoryState(id: number): Record<string, unknown> {
  return { [ANIME_SHEET_STATE_KEY]: id }
}

export function isSheetPath(malId: number, pathname: string): boolean {
  if (malId <= 0) return false
  return pathname === `/anime/${malId}` || pathname.startsWith(`/anime/${malId}/`)
}

export function isAnimeSheetDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia(ANIME_SHEET_DEVICE_QUERY).matches
}
