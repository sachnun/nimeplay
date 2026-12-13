'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { restorePageFocus } from '#lib/focus-target'
import type { Genre } from '#lib/shared/types'
import { GenreFilter } from './GenreFilter'
import { SearchBar } from './SearchBar'

export function BrowseChrome({ genres, children }: { genres: Genre[]; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const pathname = usePathname()
  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  const selectedGenre = genres.find(genre => genre.slug === segment) ?? null

  useEffect(() => {
    if (searchOpen) return
    const timer = setTimeout(() => restorePageFocus(), 0)
    return () => clearTimeout(timer)
  }, [searchOpen])

  return (
    <div className="px-6 pb-8">
      <GenreFilter
        genres={genres}
        selectedGenre={selectedGenre}
        onsearch={() => setSearchOpen(true)}
      />

      <div>{children}</div>

      <SearchBar
        open={searchOpen}
        onclose={() => setSearchOpen(false)}
        onopen={() => setSearchOpen(true)}
        genreSlug={selectedGenre?.slug}
      />
    </div>
  )
}
