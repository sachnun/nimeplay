import { afterAll, afterEach, beforeEach } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import type { PGliteInterface } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/lib/server/database/schema'
import { setNodeDatabase } from '../src/lib/server/utils/db'

const MIGRATIONS_FOLDER = new URL('../drizzle', import.meta.url).pathname

export function connect(client: PGliteInterface) {
  return drizzle({ client: client as PGlite, schema })
}

export type TestDatabase = ReturnType<typeof connect>

let template: Promise<PGliteInterface> | null = null
const clones: PGliteInterface[] = []

async function loadTemplate(): Promise<PGliteInterface> {
  template ??= (async () => {
    const client = new PGlite({ extensions: { pg_trgm } })
    await migrate(connect(client), { migrationsFolder: MIGRATIONS_FOLDER })
    return client
  })()
  return template
}

beforeEach(async () => {
  const base = await loadTemplate()
  const client = await base.clone()
  clones.push(client)
  setNodeDatabase(connect(client))
})

afterEach(async () => {
  await clones.pop()?.close()
})

afterAll(async () => {
  await Promise.all(clones.splice(0).map(client => client.close()))
  await (await template)?.close()
  template = null
  setNodeDatabase(undefined)
})
