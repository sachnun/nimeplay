import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import {
  SUPABASE_AUTH_COOKIE_NAME,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from '@/shared/supabase'

const AUTH_COOKIE_PATTERN = new RegExp(
  `(?:^|;\\s*)(?:__Secure-)?${SUPABASE_AUTH_COOKIE_NAME}(?:\\.\\d+)?=`,
)

export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (!AUTH_COOKIE_PATTERN.test(request.headers.get('cookie') ?? '')) {
    return NextResponse.next()
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  try {
    await supabase.auth.getUser()
  } catch {
    // Keep rendering; the server session helper rejects invalid sessions.
  }
  response.headers.set('cache-control', 'private, no-cache, no-store, must-revalidate, max-age=0')
  return response
}

export const config = {
  matcher: ['/((?!_next/|media/|placeholder/|favicon).*)'],
}
