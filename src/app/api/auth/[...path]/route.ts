import { neonAuth } from '@/server/auth/server'

interface AuthRouteContext {
  params: Promise<{ path: string[] }>
}

async function handle(request: Request, context: AuthRouteContext) {
  return neonAuth().handler().GET(request, context)
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT }
