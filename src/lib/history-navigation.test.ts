import { describe, expect, test } from 'bun:test'

function state(historyIndex: number) {
  return { 'sveltekit:metadata': { historyIndex } }
}

function fresh() {
  return import(`./history-navigation.ts?case=${Math.random()}`)
}

describe('history navigation depth', () => {
  test('episode switches keep the detail page as the previous entry', async () => {
    const nav = await fresh()
    const base = 1000

    nav.recordNavigation(state(base), '/')
    nav.recordNavigation(state(base + 1), '/anime/42')
    nav.recordNavigation(state(base + 2), '/anime/42/1')
    nav.recordNavigation(state(base + 2), '/anime/42/2')
    nav.recordNavigation(state(base + 2), '/anime/42/3')

    expect(nav.canGoBack(state(base + 2))).toBe(true)
    expect(nav.previousPath(state(base + 2))).toBe('/anime/42')

    nav.recordNavigation(state(base + 1), '/anime/42')
    expect(nav.previousPath(state(base + 1))).toBe('/')

    nav.recordNavigation(state(base), '/')
    expect(nav.canGoBack(state(base))).toBe(false)
  })

  test('a deep link has no in-app entry to go back to', async () => {
    const nav = await fresh()

    nav.recordNavigation(state(9000), '/anime/42/3')

    expect(nav.canGoBack(state(9000))).toBe(false)
    expect(nav.previousPath(state(9000))).toBe(null)
  })

  test('an episode opened directly from the catalog points back to the catalog', async () => {
    const nav = await fresh()
    const base = 2000

    nav.recordNavigation(state(base), '/')
    nav.recordNavigation(state(base + 1), '/anime/42/1')

    expect(nav.previousPath(state(base + 1))).toBe('/')
  })
})
