'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import dynamic from 'next/dynamic'
import { useState, type ReactNode } from 'react'
import { SpatialNavigation } from '@/components/ui/SpatialNavigation'

const ProgressSync = dynamic(() => import('@/components/ui/ProgressSync').then(module => module.ProgressSync), {
  ssr: false,
})

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <SpatialNavigation />
      <ProgressSync />
      {children}
    </QueryClientProvider>
  )
}
