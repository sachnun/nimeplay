import { AsyncLocalStorage } from 'node:async_hooks'
import { createDatabase, createDatabasePool, type Database } from '@/server/db/connection'
import { requireEnv } from '@/server/env'
import { DB_QUERY_TIMEOUT_MS } from '@/server/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '@/server/db/schema'
import {
  getRequestContext,
  isInsideUnifiedScope,
  queueAfterCallback,
  type UnifiedRequestContext,
} from 'vinext/shims/unified-request-context'

export interface DatabaseScope {
  readonly database: Database
  isCreated(): boolean
  close(): Promise<void>
}

const scopeStorage = new AsyncLocalStorage<DatabaseScope>()
const requestScopes = new WeakMap<UnifiedRequestContext, DatabaseScope>()

interface DbState {
  node?: Database
  fallback?: Database
}

const globalState = globalThis as unknown as { nimeplayDbState?: DbState }
globalState.nimeplayDbState ??= {}
const state = globalState.nimeplayDbState

type RuntimeEnvSource = () => Record<string, unknown> | undefined
let runtimeEnvSource: RuntimeEnvSource | undefined

export function setRuntimeEnvSource(source: RuntimeEnvSource): void {
  runtimeEnvSource = source
}

function runtimeDatabaseUrl(): string | undefined {
  const runtime = runtimeEnvSource?.()
  const hyperdrive = runtime?.HYPERDRIVE as { connectionString?: unknown } | undefined
  if (
    hyperdrive &&
    typeof hyperdrive === 'object' &&
    typeof hyperdrive.connectionString === 'string' &&
    hyperdrive.connectionString.length > 0
  ) {
    return hyperdrive.connectionString
  }
  const direct = runtime?.DATABASE_URL
  if (typeof direct === 'string' && direct.length > 0) return direct
  return undefined
}

function configuredDatabaseUrl(): string {
  const url = runtimeDatabaseUrl()
  if (url) return url
  return requireEnv('DATABASE_URL')
}

export function setNodeDatabase(database: unknown): void {
  state.node = database as Database
}

export function createDatabaseScope(connectionString: string): DatabaseScope {
  let pool: ReturnType<typeof createDatabasePool> | undefined
  let database: Database | undefined
  let closing: Promise<void> | undefined

  function ensure(): Database {
    if (!database) {
      pool = createDatabasePool(connectionString, {
        max: 3,
        queryTimeoutMs: DB_QUERY_TIMEOUT_MS,
      })
      database = drizzle(pool, { schema })
    }
    return database
  }

  return {
    get database() {
      return ensure()
    },
    isCreated() {
      return pool !== undefined
    },
    close() {
      closing ??= pool ? pool.end().catch(() => undefined) : Promise.resolve()
      return closing
    },
  }
}

function requestDatabaseScope(): DatabaseScope {
  const context = getRequestContext()
  let scope = requestScopes.get(context)
  if (!scope) {
    const created = createDatabaseScope(configuredDatabaseUrl())
    requestScopes.set(context, created)
    queueAfterCallback(context, () => created.close())
    scope = created
  }
  return scope
}

export function runWithDatabaseScope<T>(scope: DatabaseScope, fn: () => T): T {
  return scopeStorage.run(scope, fn)
}

export function db(): Database {
  const scope = scopeStorage.getStore()
  if (scope) return scope.database
  if (state.node) return state.node
  if (isInsideUnifiedScope()) return requestDatabaseScope().database
  if (!state.fallback) {
    const created = createDatabase(requireEnv('DATABASE_URL'), {
      max: 3,
      queryTimeoutMs: DB_QUERY_TIMEOUT_MS,
    })
    state.fallback = created.db
  }
  return state.fallback
}
