'use client'

import { useEffect } from 'react'
import { authClient } from '#lib/auth/client'
import { syncProgressMap } from '#lib/progress-map'
import { setProgressUser } from '#lib/progress-sync'

export function ProgressSync() {
  const { data: session } = authClient.useSession()
  const userId = session?.user?.id ?? null

  useEffect(() => {
    let cancelled = false
    void setProgressUser(userId).then(() => {
      if (!cancelled) void syncProgressMap()
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void syncProgressMap()
    }
    document.addEventListener('visibilitychange', refresh)
    const timer = setInterval(refresh, 300_000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      clearInterval(timer)
    }
  }, [])

  return null
}
