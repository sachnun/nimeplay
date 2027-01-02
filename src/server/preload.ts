import { preconnect, preload } from 'react-dom'
import { SUPABASE_URL } from '@/shared/supabase'

const MEDIA_ORIGIN = new URL(SUPABASE_URL).origin

export function preconnectMedia(): void {
  preconnect(MEDIA_ORIGIN)
}

export function preloadPoster(src: string | undefined): void {
  if (!src) return
  preload(src, { as: 'image', fetchPriority: 'high' })
}
