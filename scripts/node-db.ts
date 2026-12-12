import { Pool, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import ws from 'ws'
import * as schema from '#lib/server/database/schema'

neonConfig.webSocketConstructor = ws

export interface NodeDatabase {
  db: ReturnType<typeof drizzle<typeof schema>>
  close: () => Promise<void>
}

export function createNodeDatabase(url: string, max: number): NodeDatabase {
  const pool = new Pool({ connectionString: url, max })
  return {
    db: drizzle(pool, { schema }),
    close: () => pool.end(),
  }
}
