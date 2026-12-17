import { neonAuth } from '@/server/auth/server'

const handlers = neonAuth().handler()

export const { GET, POST, PUT, PATCH, DELETE } = handlers
