'use client'

import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import type { Genre } from '@/shared/types'
import { GenreFilter } from '@/components/browse/GenreFilter'
import { SearchBar } from '@/components/browse/SearchBar'

const GENRE_SCROLL_CENTER_SCRIPT =
  "(()=>{try{var el=document.querySelector('[data-genre-scroll]');if(!el)return;var active=el.querySelector('[data-active=\"true\"]');if(!active)return;var r=el.getBoundingClientRect(),a=active.getBoundingClientRect();var left=el.scrollLeft+(a.left-r.left)-(el.clientWidth-a.width)/2;el.scrollLeft=Math.max(0,Math.min(el.scrollWidth-el.clientWidth,left));if(el.scrollLeft>1){var s=el.parentElement.querySelector('[data-genre-left-shadow]');if(s){s.classList.remove('opacity-0');s.classList.add('opacity-100')}}}catch{}})()"

export function BrowseChrome({ genres, children }: { genres: Genre[]; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const pathname = usePathname()
  const segment = pathname.split('/').filter(Boolean)[0] ?? ''
  const forYou = segment === 'for-you'
  const selectedGenre = genres.find(genre => genre.slug === segment) ?? null

  return (
    <div className="px-4 sm:px-6 pt-6 pb-8">
      <GenreFilter
        genres={genres}
        selectedGenre={selectedGenre}
        forYou={forYou}
        onSearch={() => setSearchOpen(true)}
      />
      <script dangerouslySetInnerHTML={{ __html: GENRE_SCROLL_CENTER_SCRIPT }} />

      <div data-spatial-content>{children}</div>

      <SearchBar
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpen={() => setSearchOpen(true)}
        genreSlug={selectedGenre?.slug}
      />
    </div>
  )
}
