import { goto } from '$app/navigation'

interface AnimeSheetState {
  malId: number
  open: boolean
  closing: boolean
}

const initial: AnimeSheetState = { malId: 0, open: false, closing: false }

export const animeSheet = $state<AnimeSheetState>({ ...initial })

export function openAnimeSheet(malId: number, url: string): void {
  animeSheet.malId = malId
  animeSheet.open = true
  animeSheet.closing = false
  void goto(url, { shallow: true })
}

export function markAnimeSheetClosed(): void {
  animeSheet.open = false
  animeSheet.closing = false
}

export function requestAnimeSheetClosing(): void {
  if (animeSheet.open && !animeSheet.closing) animeSheet.closing = true
}
