export function canGoBack(): boolean {
  return typeof window !== 'undefined' && window.history.length > 1
}
