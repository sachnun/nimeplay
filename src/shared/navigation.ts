export const SHEET_PATH_RE = /^\/anime\/\d+\/?$/

export function animePath(malId: number): string {
  return `/anime/${malId}`
}

export function episodePath(malId: number, episodeNumber: number): string {
  return `/anime/${malId}/${episodeNumber}`
}

const HISTORY_INDEX_KEY = '__vinext_historyIndex'

function readHistoryIndex(): number | null {
  if (typeof window === 'undefined') return null
  const state = window.history.state as Record<string, unknown> | null
  const index = state?.[HISTORY_INDEX_KEY]
  if (typeof index !== 'number' || !Number.isFinite(index)) return null
  return Math.max(0, Math.trunc(index))
}

function sameOriginReferrer(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (!document.referrer) return false
  try {
    return new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

export function historyDepth(): number {
  const index = readHistoryIndex()
  if (index !== null && index > 0) return index
  if (typeof window === 'undefined') return 0
  return sameOriginReferrer() && window.history.length > 1 ? 1 : 0
}

export function canGoBack(): boolean {
  return historyDepth() > 0
}

export function isSheetPath(href: string): boolean {
  const path = href.split(/[?#]/)[0] ?? href
  return SHEET_PATH_RE.test(path)
}

export function scrollOnNavigate(href: string): boolean {
  return !isSheetPath(href)
}
