import { neon, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http'
import * as schema from '@/server/db/schema'
import { requireEnv } from '@/server/env'
import { DB_QUERY_TIMEOUT_MS } from '@/server/config'

neonConfig.fetchFunction = ((input: RequestInfo | URL, init?: RequestInit) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(DB_QUERY_TIMEOUT_MS) })) as typeof fetch

type Database = NeonHttpDatabase<typeof schema>

interface DbState {
  node?: Database
  http?: Database
}

const globalState = globalThis as unknown as { nimeplayDbState?: DbState }
globalState.nimeplayDbState ??= {}
const state = globalState.nimeplayDbState

export function setNodeDatabase(database: unknown): void {
  state.node = database as Database
}

export function db(): Database {
  if (state.node) return state.node
  state.http ??= drizzle(neon(requireEnv('DATABASE_URL')), { schema })
  return state.http
}
