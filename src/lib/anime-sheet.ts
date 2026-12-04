const ANIME_SHEET_DEVICE_QUERY = '(hover: none) and (pointer: coarse)'

export const ANIME_SHEET_DETAIL_RE = /^\/anime\/\d+\/?$/

export function isAnimeSheetDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia(ANIME_SHEET_DEVICE_QUERY).matches
}
