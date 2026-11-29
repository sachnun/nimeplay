import { afterNavigate } from '$app/navigation'
import { recordNavigation } from '#lib/history-navigation'

export { canGoBack, previousPath } from '#lib/history-navigation'

export function trackNavigation(): void {
  afterNavigate(navigation => {
    const pathname = navigation.to?.url.pathname
    if (!pathname) return
    recordNavigation(window.history.state, pathname)
  })
}
