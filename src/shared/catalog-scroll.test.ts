import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  clearAllCatalogAnchors,
  clearCatalogAnchor,
  isScrollRestoreEntry,
  normalizeCatalogPath,
  readCatalogAnchor,
  restoredScrollForCard,
  saveCatalogAnchor,
} from '@/shared/catalog-scroll'

class MemoryStorage implements Storage {
  private items = new Map<string, string>()

  get length(): number {
    return this.items.size
  }

  clear(): void {
    this.items.clear()
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.items.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.items.delete(key)
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value)
  }
}

function entry(index: number) {
  return { history: { state: { __vinext_historyIndex: index } } }
}

describe('catalog scroll anchors', () => {
  let storage: MemoryStorage

  beforeEach(() => {
    storage = new MemoryStorage()
    vi.stubGlobal('sessionStorage', storage)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('saves reads and clears anchors per normalized path', () => {
    saveCatalogAnchor('/', { malId: 61276, scrollY: 10393, offsetTop: 240 })
    saveCatalogAnchor('/genre/action/', { malId: 12, scrollY: 400, offsetTop: 10 })

    expect(readCatalogAnchor('')).toEqual({ malId: 61276, scrollY: 10393, offsetTop: 240 })
    expect(readCatalogAnchor('/?page=2')).toEqual({ malId: 61276, scrollY: 10393, offsetTop: 240 })
    expect(readCatalogAnchor('/genre/action')).toEqual({ malId: 12, scrollY: 400, offsetTop: 10 })

    clearCatalogAnchor('/')
    expect(readCatalogAnchor('/')).toBeNull()
    expect(readCatalogAnchor('/genre/action')).not.toBeNull()

    clearAllCatalogAnchors()
    expect(readCatalogAnchor('/genre/action')).toBeNull()
  })

  test('ignores malformed stored anchors', () => {
    storage.setItem('nimeplay:catalog-anchor:/', JSON.stringify({ malId: -1, scrollY: 10, offsetTop: 0 }))
    expect(readCatalogAnchor('/')).toBeNull()

    storage.setItem('nimeplay:catalog-anchor:/', JSON.stringify({ malId: 5, scrollY: 'oops', offsetTop: 0 }))
    expect(readCatalogAnchor('/')).toBeNull()

    storage.setItem('nimeplay:catalog-anchor:/', 'not json')
    expect(readCatalogAnchor('/')).toBeNull()
  })

  test('keeps unrelated session storage entries when clearing', () => {
    storage.setItem('other', 'keep')
    saveCatalogAnchor('/', { malId: 5, scrollY: 10, offsetTop: 1 })
    clearAllCatalogAnchors()
    expect(storage.getItem('other')).toBe('keep')
  })

  test('scopes anchors to the history entry index when available', () => {
    vi.stubGlobal('window', entry(1))
    saveCatalogAnchor('/', { malId: 10, scrollY: 100, offsetTop: 20 })

    vi.stubGlobal('window', entry(2))
    saveCatalogAnchor('/', { malId: 20, scrollY: 200, offsetTop: 30 })

    expect(readCatalogAnchor('/')).toEqual({ malId: 20, scrollY: 200, offsetTop: 30 })

    vi.stubGlobal('window', entry(1))
    expect(readCatalogAnchor('/')).toEqual({ malId: 10, scrollY: 100, offsetTop: 20 })

    vi.stubGlobal('window', entry(2))
    clearCatalogAnchor('/')
    expect(readCatalogAnchor('/')).toBeNull()

    vi.stubGlobal('window', entry(1))
    expect(readCatalogAnchor('/')).not.toBeNull()
  })
})

describe('history scroll entries', () => {
  test('detects entries saved by the router scroll tracking', () => {
    expect(isScrollRestoreEntry({ __vinext_scrollY: 10393 })).toBe(true)
    expect(isScrollRestoreEntry({ __vinext_scrollY: 0 })).toBe(true)
    expect(isScrollRestoreEntry({ __vinext_historyIndex: 1 })).toBe(false)
    expect(isScrollRestoreEntry({ __vinext_scrollY: '10393' })).toBe(false)
    expect(isScrollRestoreEntry(null)).toBe(false)
  })
})

describe('scroll math', () => {
  test('normalizes paths', () => {
    expect(normalizeCatalogPath('')).toBe('/')
    expect(normalizeCatalogPath('/genre/action/?x=1')).toBe('/genre/action')
    expect(normalizeCatalogPath('/')).toBe('/')
  })

  test('restores the saved card offset and clamps to document bounds', () => {
    const anchor = { malId: 1, scrollY: 1000, offsetTop: 200 }
    expect(restoredScrollForCard(anchor, 200, 1000, 5000)).toBe(1000)
    expect(restoredScrollForCard(anchor, 150, 800, 5000)).toBe(750)
    expect(restoredScrollForCard(anchor, -100, 0, 5000)).toBe(0)
    expect(restoredScrollForCard(anchor, 200, 4900, 5000)).toBe(4900)
  })
})
