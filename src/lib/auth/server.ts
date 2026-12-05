import { createNeonAuth } from '@neondatabase/auth/next/server'
import { requireEnv } from '#lib/server/utils/env'

type NeonAuth = ReturnType<typeof createNeonAuth>

let instance: NeonAuth | undefined

export function neonAuth(): NeonAuth {
  instance ??= createNeonAuth({
    baseUrl: requireEnv('NEON_AUTH_BASE_URL'),
    cookies: {
      secret: requireEnv('NEON_AUTH_COOKIE_SECRET'),
      sessionDataTtl: 300,
    },
  })
  return instance
}

export async function authSession() {
  const { data } = await neonAuth().getSession()
  return data
}
