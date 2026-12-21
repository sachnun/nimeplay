export interface CatalogAnchor {
  malId: number
  scrollY: number
  offsetTop: number
}

const ANCHOR_PREFIX = 'nimeplay:catalog-anchor:'
const CARD_ATTRIBUTE = 'data-anime-card'
const SCROLL_STATE_KEY = '__vinext_scrollY'
const HISTORY_INDEX_KEY = '__vinext_historyIndex'

function getStorage(): Storage | null {
  try {
    return (globalThis as { sessionStorage?: Storage }).sessionStorage ?? null
  } catch {
    return null
  }
}

export function normalizeCatalogPath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/)[0] || '/'
  if (withoutQuery.length > 1 && withoutQuery.endsWith('/')) return withoutQuery.slice(0, -1)
  return withoutQuery
}

function readHistoryIndex(): number | null {
  if (typeof window === 'undefined') return null
  const state: unknown = window.history.state
  if (!state || typeof state !== 'object') return null
  const index = (state as Record<string, unknown>)[HISTORY_INDEX_KEY]
  return typeof index === 'number' && Number.isSafeInteger(index) && index >= 0 ? index : null
}

function anchorKey(pathname: string): string {
  const normalized = normalizeCatalogPath(pathname)
  const index = readHistoryIndex()
  return index === null ? `${ANCHOR_PREFIX}${normalized}` : `${ANCHOR_PREFIX}${index}:${normalized}`
}

function parseAnchor(raw: string | null): CatalogAnchor | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const { malId, scrollY, offsetTop } = parsed as Partial<CatalogAnchor>
    if (typeof malId !== 'number' || !Number.isSafeInteger(malId) || malId <= 0) return null
    if (typeof scrollY !== 'number' || !Number.isFinite(scrollY) || scrollY < 0) return null
    if (typeof offsetTop !== 'number' || !Number.isFinite(offsetTop)) return null
    return { malId, scrollY, offsetTop }
  } catch {
    return null
  }
}

export function saveCatalogAnchor(pathname: string, anchor: CatalogAnchor): void {
  const storage = getStorage()
  if (!storage) return
  if (!Number.isSafeInteger(anchor.malId) || anchor.malId <= 0) return
  if (!Number.isFinite(anchor.scrollY) || anchor.scrollY < 0) return
  if (!Number.isFinite(anchor.offsetTop)) return
  try {
    storage.setItem(anchorKey(pathname), JSON.stringify(anchor))
  } catch {}
}

export function readCatalogAnchor(pathname: string): CatalogAnchor | null {
  const storage = getStorage()
  if (!storage) return null
  try {
    return parseAnchor(storage.getItem(anchorKey(pathname)))
  } catch {
    return null
  }
}

export function clearCatalogAnchor(pathname: string): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(anchorKey(pathname))
  } catch {}
}

export function clearAllCatalogAnchors(): void {
  const storage = getStorage()
  if (!storage) return
  try {
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key?.startsWith(ANCHOR_PREFIX)) keys.push(key)
    }
    for (const key of keys) storage.removeItem(key)
  } catch {}
}

export function isScrollRestoreEntry(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false
  const scrollY = (state as Record<string, unknown>)[SCROLL_STATE_KEY]
  return typeof scrollY === 'number' && Number.isFinite(scrollY)
}

export function clampScroll(target: number, maxScroll: number): number {
  if (!Number.isFinite(target)) return 0
  return Math.max(0, Math.min(Math.max(0, maxScroll), target))
}

export function restoredScrollForCard(
  anchor: CatalogAnchor,
  cardViewportTop: number,
  currentScrollY: number,
  maxScroll: number,
): number {
  const cardDocumentTop = cardViewportTop + currentScrollY
  return clampScroll(cardDocumentTop - anchor.offsetTop, maxScroll)
}

export function readAnchorFromCardTarget(target: EventTarget | null): CatalogAnchor | null {
  if (!(target instanceof Element)) return null
  const card = target.closest<HTMLElement>(`[${CARD_ATTRIBUTE}]`)
  if (!card) return null
  const malId = Number(card.dataset.animeCard)
  if (!Number.isSafeInteger(malId) || malId <= 0) return null
  return {
    malId,
    scrollY: window.scrollY,
    offsetTop: card.getBoundingClientRect().top,
  }
}

export function cardSelector(malId: number): string {
  return `[${CARD_ATTRIBUTE}="${malId}"]`
}
