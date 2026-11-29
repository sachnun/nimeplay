const HISTORY_METADATA_KEY = 'sveltekit:metadata'

type HistoryMetadata = { historyIndex?: number }

const pathsByDepth = new Map<number, string>()
let baselineIndex: number | null = null

function browserState(): unknown {
  if (typeof window === 'undefined') return null
  return window.history.state
}

function historyIndex(state: unknown): number {
  const metadata = (state as Record<string, unknown> | null)?.[HISTORY_METADATA_KEY] as HistoryMetadata | undefined
  return metadata?.historyIndex ?? 0
}

function depth(state: unknown): number {
  if (baselineIndex === null) return 0
  return historyIndex(state) - baselineIndex
}

export function recordNavigation(state: unknown, pathname: string): void {
  const index = historyIndex(state)
  if (baselineIndex === null) baselineIndex = index
  if (pathname) pathsByDepth.set(index - baselineIndex, pathname)
}

export function canGoBack(state: unknown = browserState()): boolean {
  return depth(state) > 0
}

export function previousPath(state: unknown = browserState()): string | null {
  return pathsByDepth.get(depth(state) - 1) ?? null
}
