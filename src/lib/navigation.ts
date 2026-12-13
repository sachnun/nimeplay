export const SHEET_PATH_RE = /^\/anime\/\d+\/?$/

export function canGoBack(): boolean {
  return typeof window !== 'undefined' && window.history.length > 1
}

export function isSheetPath(href: string): boolean {
  const path = href.split(/[?#]/)[0] ?? href
  return SHEET_PATH_RE.test(path)
}

export function scrollOnNavigate(href: string): boolean {
  return !isSheetPath(href)
}
