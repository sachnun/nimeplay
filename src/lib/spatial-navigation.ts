import { getNextFocus } from '@bbc/tv-lrud-spatial'

export type Direction = 'up' | 'down' | 'left' | 'right'

export const NAVIGATION_KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
} as const satisfies Record<string, Direction>

const DIRECTION_KEY_CODES = {
  up: 38,
  down: 40,
  left: 37,
  right: 39,
} as const satisfies Record<Direction, number>

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const HIDDEN_SELECTOR = '[data-spatial-ignore], [inert], [aria-hidden="true"]'

export function resolveDirection(key: string): Direction | null {
  return key in NAVIGATION_KEYS ? NAVIGATION_KEYS[key as keyof typeof NAVIGATION_KEYS] : null
}

export function activeScope(): HTMLElement {
  const scopes = document.querySelectorAll<HTMLElement>('[data-spatial-scope]')
  return scopes.length > 0 ? scopes[scopes.length - 1] : document.body
}

export function isSpatialNavigationDisabled(): boolean {
  return document.querySelector('[data-spatial-disabled]') !== null
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

function isVisible(element: HTMLElement): boolean {
  if (element.closest(HIDDEN_SELECTOR)) return false
  const style = window.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

export function collectFocusables(scope: ParentNode): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible)
}

export function focusElement(element: HTMLElement): void {
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
}

let lastPageFocus: HTMLElement | null = null

export function trackFocus(target: EventTarget | null): void {
  if (!(target instanceof HTMLElement)) return
  if (target.closest('[data-spatial-scope]')) return
  if (!target.matches(FOCUSABLE_SELECTOR)) return
  lastPageFocus = target
}

export function recallFocus(scope: HTMLElement): HTMLElement | null {
  const remembered = lastPageFocus
  if (!remembered || !remembered.isConnected) return null
  return scope.contains(remembered) && isVisible(remembered) ? remembered : null
}

export function restoreFocus(): void {
  const remembered = lastPageFocus
  if (!remembered || !remembered.isConnected || !isVisible(remembered)) return
  focusElement(remembered)
}

function findActiveElement(scope: HTMLElement): HTMLElement | null {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active === document.body) return null
  const element = active.matches(FOCUSABLE_SELECTOR) ? active : active.closest(FOCUSABLE_SELECTOR)
  if (!(element instanceof HTMLElement) || !scope.contains(element)) return null
  return isVisible(element) ? element : null
}

function defaultFocus(focusables: readonly HTMLElement[], direction: Direction): HTMLElement {
  if (direction === 'down' || direction === 'right') {
    const content = document.querySelector('[data-spatial-content]')
    const preferred = content ? focusables.find(element => content.contains(element)) : undefined
    if (preferred) return preferred
  }
  return focusables[0]
}

export function handleSpatialNavigation(event: KeyboardEvent): boolean {
  const direction = resolveDirection(event.key)
  if (!direction) return false
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
  const allowTypingExit =
    direction === 'down' && event.target instanceof HTMLElement && Boolean(event.target.closest('[data-spatial-input-down]'))
  if (isSpatialNavigationDisabled() || (isTypingTarget(event.target) && !allowTypingExit)) return false

  const scope = activeScope()
  const keyCode = DIRECTION_KEY_CODES[direction]
  const active = findActiveElement(scope)

  if (!active) {
    const remembered = recallFocus(scope)
    if (remembered) {
      const next = getNextFocus(remembered, keyCode, scope)
      focusElement(next ?? remembered)
      event.preventDefault()
      return true
    }
    const focusables = collectFocusables(scope)
    const fallback = defaultFocus(focusables, direction)
    if (!fallback) return false
    focusElement(fallback)
    event.preventDefault()
    return true
  }

  const next = getNextFocus(active, keyCode, scope)
  if (!next || next === active) return false

  focusElement(next)
  event.preventDefault()
  return true
}
