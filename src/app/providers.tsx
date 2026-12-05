'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { SpatialNavigation } from '#lib/components/SpatialNavigation'
import { ProgressSync } from '#lib/components/ProgressSync'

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
