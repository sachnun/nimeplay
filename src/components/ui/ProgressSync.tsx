'use client'

import { useEffect } from 'react'
import { authClient } from '@/shared/auth'
import { reloadProgressMap, syncProgressMap } from '@/shared/progress-map'
import { setProgressUser } from '@/shared/progress-sync'
import { subscribeProgressChanges, subscribeRemoteProgress } from '@/shared/storage'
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
    const reload = () => void reloadProgressMap()
    const unsubscribeLocal = subscribeProgressChanges(reload)
    const unsubscribeRemote = subscribeRemoteProgress(reload)
    return () => {
      unsubscribeLocal()
      unsubscribeRemote()
    }
  }, [])

  useEffect(() => {
    const refresh = (force = false) => {
      if (document.visibilityState === 'visible') void syncProgressMap(undefined, { force })
    }
    const onVisibility = () => refresh(true)
    const onFocus = () => refresh()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    const timer = setInterval(() => refresh(), PROGRESS_SYNC_INTERVAL_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      clearInterval(timer)
    }
  }, [])

  return null
}
