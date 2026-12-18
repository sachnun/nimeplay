'use client'

import { useSyncExternalStore } from 'react'

export const EASTER_EGG_COMMAND = 'hesoyam'
export const EASTER_EGG_BADGE = '99999 Eps'
export const SEARCH_PLACEHOLDER = 'Search anime...'
export const EASTER_EGG_PLACEHOLDER = 'Type hesoyam...'
export const EASTER_EGG_PLACEHOLDER_CHANCE = 0.2
export const EASTER_EGG_CURSE_CHANCE = 0.05
export const EASTER_EGG_CURSE_CHANCE_HORROR = 0.6
export const HORROR_GENRE_SLUG = 'horror'

export type AnimeBadgeType = 'episode' | 'label'

let active = false
let activePath: string | null = null
let cursePending = false
let cursedMalId: number | null = null
const listeners = new Set<() => void>()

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

export function curseChanceForGenre(genreSlug?: string): number {
  return genreSlug?.trim().toLowerCase() === HORROR_GENRE_SLUG
    ? EASTER_EGG_CURSE_CHANCE_HORROR
    : EASTER_EGG_CURSE_CHANCE
}

export function rollEasterEggCurse(
  random: () => number = Math.random,
  chance = EASTER_EGG_CURSE_CHANCE,
): boolean {
  return random() < chance
}

export function resolveAnimeUnaffected(malId: number): boolean {
  if (cursedMalId !== null) return cursedMalId === malId
  if (!cursePending) return false
  cursePending = false
  cursedMalId = malId
  return true
}

export function isCursedAnime(malId: number): boolean {
  return cursedMalId === malId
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

export function activateEasterEgg(genreSlug?: string, random: () => number = Math.random): void {
  if (!active) {
    cursedMalId = null
    cursePending = rollEasterEggCurse(random, curseChanceForGenre(genreSlug))
  }
  activePath = window.location.pathname
  setActive(true)
}

export function resetEasterEgg(pathname: string): void {
  const malId = detailMalIdFromPathname(pathname)
  const keepCursed = malId !== null && cursedMalId === malId
  if (!keepCursed && (cursedMalId !== null || cursePending)) {
    cursedMalId = null
    cursePending = false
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
