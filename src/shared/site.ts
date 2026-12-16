const DEFAULT_SITE_URL = 'https://nimeplay.web.id'

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL
export const SITE_NAME = 'Nimeplay'
export const SITE_DESCRIPTION = 'Minimal anime streaming without ads, comments, or popups.'

export function formatAnimeTitle(title: string, japanese?: string): string {
  return japanese ? `${title} (${japanese})` : title
}

export function episodeTitle(title: string, episode: number): string {
  return `${title} Episode ${episode}`
}

export function episodeDescription(title: string, episode: number): string {
  return `Stream ${title} episode ${episode} on ${SITE_NAME} without ads, comments, or popups.`
}
