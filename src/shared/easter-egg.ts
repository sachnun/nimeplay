'use client'

import { useSyncExternalStore } from 'react'

export const EASTER_EGG_COMMAND = 'hesoyam'
export const EASTER_EGG_BADGE = '99999 Eps'
export const SEARCH_PLACEHOLDER = 'Search anime...'
export const EASTER_EGG_PLACEHOLDER = 'Type hesoyam...'
export const EASTER_EGG_PLACEHOLDER_CHANCE = 0.2
export const EASTER_EGG_UNAFFECTED_CHANCE = 0.05

export type AnimeBadgeType = 'episode' | 'label'

let active = false
let activePath: string | null = null
const listeners = new Set<() => void>()
const unaffectedAnime = new Map<number, boolean>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  for (const listener of listeners) listener()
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
  notify()
}

function detailMalIdFromPathname(pathname: string): number | null {
  const match = /^\/anime\/(\d+)\/?$/.exec(pathname)
  if (!match) return null
  const malId = Number(match[1])
  return Number.isFinite(malId) && malId > 0 ? malId : null
}

export function isEasterEggCommand(query: string): boolean {
  return query.trim().toLowerCase() === EASTER_EGG_COMMAND
}

export function pickSearchPlaceholder(random: () => number = Math.random): string {
  return random() < EASTER_EGG_PLACEHOLDER_CHANCE ? EASTER_EGG_PLACEHOLDER : SEARCH_PLACEHOLDER
}

export function rollEasterEggUnaffected(random: () => number = Math.random): boolean {
  return random() < EASTER_EGG_UNAFFECTED_CHANCE
}

export function resolveAnimeUnaffected(malId: number, random: () => number = Math.random): boolean {
  const cached = unaffectedAnime.get(malId)
  if (cached !== undefined) return cached
  const unaffected = rollEasterEggUnaffected(random)
  unaffectedAnime.set(malId, unaffected)
  return unaffected
}

export function isCursedAnime(malId: number): boolean {
  return unaffectedAnime.get(malId) === true
}

export function resolveAnimeBadge(
  badge: string,
  badgeType: AnimeBadgeType,
  easterEgg: boolean,
  unaffected = false,
): string {
  if (!easterEgg || badgeType !== 'episode' || unaffected) return badge
  return EASTER_EGG_BADGE
}

export function activateEasterEgg(): void {
  if (!active) unaffectedAnime.clear()
  activePath = window.location.pathname
  setActive(true)
}

export function resetEasterEgg(pathname: string): void {
  const malId = detailMalIdFromPathname(pathname)
  const keepCursed = malId !== null && unaffectedAnime.get(malId) === true
  if (keepCursed) {
    if (unaffectedAnime.size > 1) {
      unaffectedAnime.clear()
      unaffectedAnime.set(malId, true)
    }
  } else if (unaffectedAnime.size > 0) {
    unaffectedAnime.clear()
    notify()
  }
  if (activePath === null || activePath === pathname) return
  activePath = null
  setActive(false)
}

export function useEasterEgg(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function useCursedAnime(malId: number): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isCursedAnime(malId),
    () => false,
  )
}
