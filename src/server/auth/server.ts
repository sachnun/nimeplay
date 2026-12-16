import { createNeonAuth } from '@neondatabase/auth/next/server'
import { requireEnv } from '@/server/env'

const SESSION_DATA_TTL_SECONDS = 300

type NeonAuth = ReturnType<typeof createNeonAuth>

let instance: NeonAuth | undefined

export function neonAuth(): NeonAuth {
  instance ??= createNeonAuth({
    baseUrl: requireEnv('NEON_AUTH_BASE_URL'),
    cookies: {
      secret: requireEnv('NEON_AUTH_COOKIE_SECRET'),
      sessionDataTtl: SESSION_DATA_TTL_SECONDS,
    },
  })
  return instance
}

export async function authSession() {
  const { data } = await neonAuth().getSession()
  return data
}
