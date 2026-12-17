import type { ReactNode } from 'react'
import { BrowseChrome } from '@/components/browse/BrowseChrome'
import type { Genre } from '@/shared/types'
import { genreList } from '@/modules/read-model'

export default async function NavLayout({ children }: { children: ReactNode }) {
  let genres: Genre[] = []
  try {
    genres = await genreList()
  } catch {
    genres = []
  }
  return <BrowseChrome genres={genres}>{children}</BrowseChrome>
}
