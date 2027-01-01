import { NextResponse, type NextRequest } from 'next/server'
import { claimLegacyProgress } from '@/modules/progress/legacy-claim'
import { createSupabaseServerClient } from '@/server/auth/server'

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/'
  return value
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const next = safeNext(url.searchParams.get('next'))
  if (!code) {
    return NextResponse.redirect(new URL('/?auth_error=missing_code', url.origin))
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    return NextResponse.redirect(new URL('/?auth_error=exchange_failed', url.origin))
  }
  const user = data.session?.user ?? data.user
  if (user?.id) {
    try {
      await claimLegacyProgress(user.id, user.email)
    } catch (claimError) {
      console.error('[auth] failed to claim legacy progress:', claimError)
    }
  }
  return NextResponse.redirect(new URL(next, url.origin))
}
