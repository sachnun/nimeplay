import { createDatabase, type Database } from '@/server/db/connection'

interface NodeDatabase {
  db: Database
  close: () => Promise<void>
}

export function createNodeDatabase(url: string, max: number): NodeDatabase {
  const { pool, db } = createDatabase(url, { max })
  return {
    db,
    close: () => pool.end(),
  }
}
