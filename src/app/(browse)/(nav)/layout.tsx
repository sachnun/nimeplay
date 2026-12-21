import type { ReactNode } from 'react'
import { BrowseChrome } from '@/components/browse/BrowseChrome'
import { ProgressProvider } from '@/components/ui/ProgressProvider'
import type { Genre } from '@/shared/types'
import { getSessionProgress } from '@/modules/progress/progress-session'
import { readGenreList } from '@/modules/read-model'

export default async function NavLayout({ children }: { children: ReactNode }) {
  const [genres, progress] = await Promise.all([
    readGenreList().catch((): Genre[] => []),
    getSessionProgress(),
  ])
  return (
    <ProgressProvider seed={progress}>
      <BrowseChrome genres={genres}>{children}</BrowseChrome>
    </ProgressProvider>
  )
}
