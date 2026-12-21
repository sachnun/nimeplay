import { getDb, isBrowser } from './db'

export async function getAutoSkip(): Promise<boolean> {
  if (!isBrowser()) return false
  try {
    const db = await getDb()
    return (await db.get('prefs', 'autoskip')) === '1'
  } catch {
    return false
  }
}

export async function setAutoSkip(value: boolean): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  await db.put('prefs', value ? '1' : '0', 'autoskip')
}
