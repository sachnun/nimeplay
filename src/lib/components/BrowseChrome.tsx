'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import type { Genre } from '#lib/shared/types'
import { GenreFilter } from './GenreFilter'
import { SearchBar } from './SearchBar'

export function BrowseChrome({ genres, children }: { genres: Genre[]; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const router = useRouter()
  const pathname = usePathname()
  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  const selectedGenre = genres.find(genre => genre.slug === segment) ?? null

  return (
    <div className="px-6 pb-8">
      <GenreFilter
        genres={genres}
        selectedGenre={selectedGenre}
        onsearch={() => setSearchOpen(true)}
        onsignin={() => {
          setSearchOpen(false)
          router.push('/auth/sign-in')
        }}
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
