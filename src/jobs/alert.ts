import { sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'
import { ALERT_COOLDOWN_MS } from './config'

async function claim(key: string): Promise<boolean> {
  const result = await db().execute(sql`
    insert into app_state (key, value, updated_at)
    values (${`alert:${key}`}, '', now())
    on conflict (key) do update
      set value = '', updated_at = now()
      where app_state.updated_at < now() - make_interval(secs => ${ALERT_COOLDOWN_MS / 1000}::double precision)
    returning key
  `)
  return resultRows(result).length > 0
}

export async function alert(key: string, message: string, fields?: Record<string, unknown>): Promise<void> {
  try {
    if (!(await claim(key))) return
  } catch (error) {
    console.error('[alert] claim failed:', error instanceof Error ? error.message : error)
    return
  }

  console.warn(`[alert] ${message}`, fields ? JSON.stringify(fields) : '')
}
