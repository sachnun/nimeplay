import { Suspense, type ReactNode } from 'react'
import { BrowseChrome } from '@/components/browse/BrowseChrome'
import type { Genre } from '@/shared/types'
import { genreList } from '@/modules/read-model'

export default function NavLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<BrowseChromeFallback />}>
      <NavChrome>{children}</NavChrome>
    </Suspense>
  )
}

async function NavChrome({ children }: { children: ReactNode }) {
  let genres: Genre[] = []
  try {
    genres = await genreList()
  } catch {
    genres = []
  }
  return <BrowseChrome genres={genres}>{children}</BrowseChrome>
}

function BrowseChromeFallback() {
  return (
    <div className="px-6 pb-8">
      <div className="mb-4 flex gap-2 overflow-hidden pt-8 pb-2 -ml-1 pl-1 pr-12">
        <div className="h-7 w-[30px] shrink-0 rounded-full bg-white/10 animate-pulse" />
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="h-7 w-20 shrink-0 rounded-full bg-white/10 animate-pulse" />
        ))}
      </div>
    </div>
  )
}
