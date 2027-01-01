'use client'

import { createBrowserClient } from '@supabase/ssr'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import {
  SUPABASE_AUTH_COOKIE_NAME,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from '@/shared/supabase'

let browserClient: SupabaseClient | undefined

export function supabaseBrowserClient(): SupabaseClient {
  browserClient ??= createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
  })
  return browserClient
}

export function useSession(): { data: Session | null; isPending: boolean } {
  const [session, setSession] = useState<Session | null>(null)
  const [isPending, setIsPending] = useState(true)

  useEffect(() => {
    const client = supabaseBrowserClient()
    let active = true

    void client.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setIsPending(false)
    })

    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setIsPending(false)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  return { data: session, isPending }
}

export async function signInWithGoogle(callbackPath: string): Promise<void> {
  const next = callbackPath.startsWith('/') ? callbackPath : '/'
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
  const { error } = await supabaseBrowserClient().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await supabaseBrowserClient().auth.signOut()
  if (error) throw error
}
