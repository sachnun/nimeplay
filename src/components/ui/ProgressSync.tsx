'use client'

import { useEffect } from 'react'
import { authClient } from '@/shared/auth'
import { reloadProgressMap, syncProgressMap } from '@/shared/progress-map'
import { setProgressUser } from '@/shared/progress-sync'
import { subscribeProgressChanges } from '@/shared/storage'
import { PROGRESS_SYNC_INTERVAL_MS } from '@/shared/progress'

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
    const unsubscribe = subscribeProgressChanges(() => void reloadProgressMap())
    return () => {
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void syncProgressMap()
    }
    document.addEventListener('visibilitychange', refresh)
    const timer = setInterval(refresh, PROGRESS_SYNC_INTERVAL_MS)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      clearInterval(timer)
    }
  }, [])

  return null
}
