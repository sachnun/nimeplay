'use client'

import { useLayoutEffect, useMemo, type ReactNode } from 'react'
import type { ProgressSeed } from '@/shared/progress'
import { latestProgressMap, ProgressSeedContext, seedProgressMap } from '@/shared/progress-map'
import { primeProgress } from '@/shared/progress-sync'

interface ProgressProviderProps {
  seed?: ProgressSeed | null
  episodeSeed?: ProgressSeed | null
  children: ReactNode
}

export function ProgressProvider({ seed = null, episodeSeed = null, children }: ProgressProviderProps) {
  const value = useMemo(
    () => ({
      seed,
      episodeSeed,
      latest: latestProgressMap((seed ?? episodeSeed)?.items ?? []),
    }),
    [seed, episodeSeed],
  )

  useLayoutEffect(() => {
    const seeded = seed ? seedProgressMap(seed.items) : false
    if (seed && seeded) primeProgress(seed)
    if (episodeSeed) primeProgress(episodeSeed)
  }, [seed, episodeSeed])

  return <ProgressSeedContext.Provider value={value}>{children}</ProgressSeedContext.Provider>
}
