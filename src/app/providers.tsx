'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { SpatialNavigation } from '@/components/ui/SpatialNavigation'
import { clearAllCatalogAnchors } from '@/shared/catalog-scroll'
import { resetEasterEgg } from '@/shared/easter-egg'

const ProgressSync = dynamic(() => import('@/components/ui/ProgressSync').then(module => module.ProgressSync), {
  ssr: false,
})

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 30 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  )

  useEffect(() => {
    resetEasterEgg(pathname)
  }, [pathname])

  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) clearAllCatalogAnchors()
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <SpatialNavigation />
      <ProgressSync />
      {children}
    </QueryClientProvider>
  )
}
