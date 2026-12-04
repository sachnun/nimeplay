import { neon, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http'
import * as schema from '../../database/schema'
import { requireEnv } from '../env'

const QUERY_TIMEOUT_MS = 15000

neonConfig.fetchFunction = ((input: RequestInfo | URL, init?: RequestInit) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(QUERY_TIMEOUT_MS) })) as typeof fetch

export type Database = NeonHttpDatabase<typeof schema>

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

export function resultRows<T>(result: unknown): T[] {
  return (Array.isArray(result) ? result : ((result as { rows?: T[] }).rows ?? [])) as T[]
}
