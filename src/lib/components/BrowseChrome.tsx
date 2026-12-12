'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import type { Genre } from '#lib/shared/types'
import { SearchBar } from './SearchBar'

const GenreFilter = dynamic(() => import('./GenreFilter').then(module => module.GenreFilter), { ssr: false })

export function BrowseChrome({ genres, children }: { genres: Genre[]; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const pathname = usePathname()
  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  const selectedGenre = genres.find(genre => genre.slug === segment) ?? null

  return (
    <div className="px-6 pb-8">
      <GenreFilter
        genres={genres}
        selectedGenre={selectedGenre}
        onsearch={() => setSearchOpen(true)}
      />

      <div data-spatial-content>{children}</div>

      <SearchBar
        open={searchOpen}
        onclose={() => setSearchOpen(false)}
        onopen={() => setSearchOpen(true)}
        genreSlug={selectedGenre?.slug}
      />
    </div>
  )
}
