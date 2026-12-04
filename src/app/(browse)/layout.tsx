import type { ReactNode } from 'react'
import { AnimeSheetHost } from '#lib/components/AnimeSheetHost'

export default function BrowseLayout({ children }: { children: ReactNode }) {
  return <AnimeSheetHost>{children}</AnimeSheetHost>
}
