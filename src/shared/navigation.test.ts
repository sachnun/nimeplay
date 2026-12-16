import { afterEach, describe, expect, test, vi } from 'vitest'
import { animePath, canGoBack, episodePath, historyDepth, isSheetPath, scrollOnNavigate } from '@/shared/navigation'

function stubHistory(options: { index?: number | null; length?: number; referrer?: string; origin?: string }) {
  const origin = options.origin ?? 'https://nimeplay.test'
  const state = options.index === null || options.index === undefined ? null : { __vinext_historyIndex: options.index }
  vi.stubGlobal('window', { history: { state, length: options.length ?? 1 }, location: { origin } })
  vi.stubGlobal('document', { referrer: options.referrer ?? '' })
}

describe('back navigation depth', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('has no back target when the browser is the first history entry', () => {
    expect(historyDepth()).toBe(0)
    expect(canGoBack()).toBe(false)
  })

  test('treats a direct or search engine landing as having no in-app back target', () => {
    stubHistory({ index: 0, length: 3, referrer: 'https://www.google.com/' })
    expect(canGoBack()).toBe(false)
  })

  test('counts a same-origin referrer as a back target when the app restarts at index 0', () => {
    stubHistory({ index: 0, length: 2, referrer: 'https://nimeplay.test/history' })
    expect(historyDepth()).toBe(1)
    expect(canGoBack()).toBe(true)
  })

  test('counts in-app history entries as back targets', () => {
    stubHistory({ index: 1 })
    expect(historyDepth()).toBe(1)
    expect(canGoBack()).toBe(true)
  })

  test('keeps the back target after a reload of an in-app entry', () => {
    stubHistory({ index: 2, length: 4 })
    expect(canGoBack()).toBe(true)
  })

  test('falls back to the referrer when the history state carries no index', () => {
    stubHistory({ index: null, length: 2, referrer: 'https://nimeplay.test/action' })
    expect(canGoBack()).toBe(true)
    stubHistory({ index: null, length: 2, referrer: 'https://www.google.com/' })
    expect(canGoBack()).toBe(false)
  })

  test('ignores negative or malformed indexes', () => {
    stubHistory({ index: -3 })
    expect(historyDepth()).toBe(0)
    vi.stubGlobal('window', { history: { state: { __vinext_historyIndex: 'x' }, length: 1 }, location: { origin: 'https://nimeplay.test' } })
    expect(historyDepth()).toBe(0)
  })
})

describe('route paths', () => {
  test('builds anime detail and episode paths', () => {
    expect(animePath(52991)).toBe('/anime/52991')
    expect(episodePath(52991, 3)).toBe('/anime/52991/3')
  })
})

describe('sheet navigation', () => {
  test('matches anime detail paths that render as a sheet', () => {
    expect(isSheetPath('/anime/62922')).toBe(true)
    expect(isSheetPath('/anime/62922/')).toBe(true)
    expect(isSheetPath('/anime/62922?ref=home')).toBe(true)
  })

  test('ignores player, list, and other paths', () => {
    expect(isSheetPath('/anime/62922/3')).toBe(false)
    expect(isSheetPath('/')).toBe(false)
    expect(isSheetPath('/action')).toBe(false)
    expect(isSheetPath('/history')).toBe(false)
  })

  test('keeps the page scroll only when a sheet opens', () => {
    expect(scrollOnNavigate('/anime/62922')).toBe(false)
    expect(scrollOnNavigate('/anime/62922/3')).toBe(true)
    expect(scrollOnNavigate('/action')).toBe(true)
  })
})
