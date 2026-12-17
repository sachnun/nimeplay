'use client'

import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import type { Genre } from '@/shared/types'
import { GenreFilter } from '@/components/browse/GenreFilter'
import { SearchBar } from '@/components/browse/SearchBar'

export function BrowseChrome({ genres, children }: { genres: Genre[]; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const pathname = usePathname()
  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  const forYou = segment === 'for-you'
  const selectedGenre = genres.find(genre => genre.slug === segment) ?? null

  return (
    <div className="px-4 sm:px-6 pt-8 pb-8">
      <GenreFilter
        genres={genres}
        selectedGenre={selectedGenre}
        forYou={forYou}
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
