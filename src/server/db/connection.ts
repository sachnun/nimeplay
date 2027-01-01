import { drizzle } from 'drizzle-orm/node-postgres'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import type { PoolConfig } from 'pg'
import * as schema from '@/server/db/schema'

export type Database = NodePgDatabase<typeof schema>

export interface PgPoolOptions {
  max?: number
  queryTimeoutMs?: number
  connectionTimeoutMs?: number
}

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]'
}

export function pgPoolConfig(url: string, options: PgPoolOptions = {}): PoolConfig {
  const parsed = new URL(url)
  const sslMode = parsed.searchParams.get('sslmode')
  parsed.searchParams.delete('sslmode')
  const local = isLocalHost(parsed.hostname)
  const useSsl = !local && sslMode !== null && sslMode !== 'disable' && sslMode !== 'allow' && sslMode !== 'prefer'
  return {
    connectionString: parsed.toString(),
    max: options.max ?? 3,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? 10_000,
    query_timeout: options.queryTimeoutMs ?? 0,
    idleTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  }
}

export function createDatabasePool(url: string, options: PgPoolOptions = {}): Pool {
  const pool = new Pool(pgPoolConfig(url, options))
  pool.on('error', error => {
    if (pool.ending) return
    console.error('[db] idle client error:', error.message)
  })
  return pool
}

export function createDatabase(url: string, options: PgPoolOptions = {}): {
  pool: Pool
  db: Database
} {
  const pool = createDatabasePool(url, options)
  return { pool, db: drizzle(pool, { schema }) }
}
