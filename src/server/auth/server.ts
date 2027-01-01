import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  SUPABASE_AUTH_COOKIE_NAME,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from '@/shared/supabase'

export function createSupabaseServerClient(): SupabaseClient {
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
    cookies: {
      getAll: async () => {
        try {
          return (await cookies()).getAll()
        } catch {
          return []
        }
      },
      setAll: async cookiesToSet => {
        try {
          const store = await cookies()
          for (const { name, value, options } of cookiesToSet) {
            if (value) store.set(name, value, options)
            else store.delete(name)
          }
        } catch {
          // Server Components cannot write cookies; the proxy refreshes tokens before rendering.
        }
      },
    },
  })
}

export async function authSession() {
  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase.auth.getClaims()
  if (error || !data?.claims) return null
  const claims = data.claims
  const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>
  const email = typeof claims.email === 'string' ? claims.email : undefined
  const name =
    typeof metadata.name === 'string'
      ? metadata.name
      : typeof metadata.full_name === 'string'
        ? metadata.full_name
        : undefined
  return {
    user: {
      id: String(claims.sub),
      email,
      name,
    },
  }
}
