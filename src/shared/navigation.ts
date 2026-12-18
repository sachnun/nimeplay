export function animePath(malId: number): string {
  return `/anime/${malId}`
}

export function episodePath(malId: number, episodeNumber: number): string {
  return `/anime/${malId}/${episodeNumber}`
}

interface NavigationLike {
  readonly canGoBack: boolean
}

interface HistoryView {
  readonly navigation?: NavigationLike
  readonly history: { readonly length: number }
  readonly document: { readonly referrer: string }
  readonly location: { readonly origin: string }
}

function isSameOriginReferrer(view: HistoryView): boolean {
  if (!view.document.referrer) return false
  try {
    return new URL(view.document.referrer).origin === view.location.origin
  } catch {
    return false
  }
}

export function canNavigateBack(view: HistoryView): boolean {
  if (view.navigation) return view.navigation.canGoBack
  return view.history.length > 1 && isSameOriginReferrer(view)
}
