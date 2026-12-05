import { preload } from 'react-dom'

export function preloadPoster(src: string | undefined): void {
  if (!src) return
  preload(src, { as: 'image', fetchPriority: 'high' })
}
