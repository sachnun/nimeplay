import type { ReactNode } from 'react'
import { BrowseChrome } from '@/components/browse/BrowseChrome'
import { ProgressProvider } from '@/components/ui/ProgressProvider'
import type { Genre } from '@/shared/types'
import { sessionProgress } from '@/modules/progress/session'
import { genreList } from '@/modules/read-model'

export default async function NavLayout({ children }: { children: ReactNode }) {
  const [genres, progress] = await Promise.all([
    genreList().catch((): Genre[] => []),
    sessionProgress(),
  ])
  return (
    <ProgressProvider seed={progress}>
      <BrowseChrome genres={genres}>{children}</BrowseChrome>
    </ProgressProvider>
  )
}
