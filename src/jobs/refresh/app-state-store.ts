import { eq, sql } from 'drizzle-orm'
import { appState } from '@/server/db/schema'
import { db } from '@/server/db/client'

export async function getAppState(key: string): Promise<string | null> {
  const [row] = await db().select({ value: appState.value }).from(appState).where(eq(appState.key, key)).limit(1)
  return row?.value ?? null
}

export async function setAppState(key: string, value: string): Promise<void> {
  await db().execute(sql`insert into app_state (key, value, updated_at)
    values (${key}, ${value}, now())
    on conflict (key) do update set value = ${value}, updated_at = now()`)
}
