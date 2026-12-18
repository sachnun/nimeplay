'use client'

import { useSyncExternalStore } from 'react'

export const EASTER_EGG_COMMAND = 'hesoyam'
export const EASTER_EGG_BADGE = '99999 Eps'
export const SEARCH_PLACEHOLDER = 'Search anime...'
export const EASTER_EGG_PLACEHOLDER = 'Type hesoyam...'
export const EASTER_EGG_PLACEHOLDER_CHANCE = 0.2

export type AnimeBadgeType = 'episode' | 'label'

let active = false
let activePath: string | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): boolean {
  return active
}

function getServerSnapshot(): boolean {
  return false
}

function setActive(next: boolean): void {
  if (active === next) return
  active = next
  for (const listener of listeners) listener()
}

export function isEasterEggCommand(query: string): boolean {
  return query.trim().toLowerCase() === EASTER_EGG_COMMAND
}

export function pickSearchPlaceholder(random: () => number = Math.random): string {
  return random() < EASTER_EGG_PLACEHOLDER_CHANCE ? EASTER_EGG_PLACEHOLDER : SEARCH_PLACEHOLDER
}

export function resolveAnimeBadge(badge: string, badgeType: AnimeBadgeType, easterEgg: boolean): string {
  if (!easterEgg || badgeType !== 'episode') return badge
  return EASTER_EGG_BADGE
}

export function activateEasterEgg(): void {
  activePath = window.location.pathname
  setActive(true)
}

export function resetEasterEgg(pathname: string): void {
  if (activePath === null || activePath === pathname) return
  activePath = null
  setActive(false)
}

export function useEasterEgg(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
