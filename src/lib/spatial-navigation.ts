export type Direction = 'up' | 'down' | 'left' | 'right'

export interface SpatialRect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SpatialNode<T> {
  value: T
  rect: SpatialRect
}

export const NAVIGATION_KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
} as const satisfies Record<string, Direction>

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
const MAX_FALLBACK_CROSS_PX = 120

export function resolveDirection(key: string): Direction | null {
  return key in NAVIGATION_KEYS ? NAVIGATION_KEYS[key as keyof typeof NAVIGATION_KEYS] : null
}

export function rectOf(element: Element): SpatialRect {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
}

function crossOverlap(origin: SpatialRect, candidate: SpatialRect, horizontal: boolean): number {
  if (horizontal) {
    return Math.min(origin.bottom, candidate.bottom) - Math.max(origin.top, candidate.top)
  }
  return Math.min(origin.right, candidate.right) - Math.max(origin.left, candidate.left)
}

export function findBestCandidate<T>(
  origin: SpatialRect,
  nodes: readonly SpatialNode<T>[],
  direction: Direction,
): T | null {
  const horizontal = direction === 'left' || direction === 'right'
  const sign = direction === 'left' || direction === 'up' ? -1 : 1
  const originX = (origin.left + origin.right) / 2
  const originY = (origin.top + origin.bottom) / 2
  let aligned: { value: T; score: number } | null = null
  let fallback: { value: T; score: number } | null = null

  for (const node of nodes) {
    const candidateX = (node.rect.left + node.rect.right) / 2
    const candidateY = (node.rect.top + node.rect.bottom) / 2
    const dx = candidateX - originX
    const dy = candidateY - originY
    const primary = horizontal ? dx : dy
    if (primary * sign <= 0) continue
    const axis = Math.abs(primary)
    const cross = Math.abs(horizontal ? dy : dx)
    if (axis === 0 && cross === 0) continue
    const score = axis + cross * 3
    const overlaps = crossOverlap(origin, node.rect, horizontal) > 0
    if (!overlaps && (cross > axis || cross > MAX_FALLBACK_CROSS_PX)) continue
    const current = overlaps ? aligned : fallback
    if (current && current.score <= score) continue
    if (overlaps) aligned = { value: node.value, score }
    else fallback = { value: node.value, score }
  }

  return (aligned ?? fallback)?.value ?? null
}

export function activeScope(): ParentNode {
  const scopes = document.querySelectorAll<HTMLElement>('[data-spatial-scope]')
  return scopes.length > 0 ? scopes[scopes.length - 1] : document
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

function findActiveElement(focusables: readonly HTMLElement[]): HTMLElement | null {
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) return null
  if (focusables.includes(active)) return active
  const closest = active.closest(FOCUSABLE_SELECTOR)
  return closest instanceof HTMLElement && focusables.includes(closest) ? closest : null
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

  const focusables = collectFocusables(activeScope())
  if (focusables.length === 0) return false

  const active = findActiveElement(focusables)
  if (!active) {
    focusElement(defaultFocus(focusables, direction))
    event.preventDefault()
    return true
  }

  const nodes = focusables
    .filter(element => element !== active && !active.contains(element) && !element.contains(active))
    .map(element => ({ value: element, rect: rectOf(element) }))
  const next = findBestCandidate(rectOf(active), nodes, direction)
  if (!next) return false

  focusElement(next)
  event.preventDefault()
  return true
}
