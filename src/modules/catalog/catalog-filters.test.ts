import { describe, expect, test } from 'vitest'
import { PgDialect } from 'drizzle-orm/pg-core'
import { BLOCKED_GENRE_SLUGS, PAGE_SIZE } from '@/modules/catalog/catalog-constants'
import { statusCondition } from '@/modules/catalog/catalog-filters'

describe('catalog constants', () => {
  test('exposes the page size and blocked genres', () => {
    expect(PAGE_SIZE).toBe(48)
    expect(BLOCKED_GENRE_SLUGS).toEqual(['hentai'])
  })
})

function renderStatus(status: 'ONGOING' | 'COMPLETED'): string {
  const condition = statusCondition(status)
  if (!condition) throw new Error('Expected status condition to be defined')
  return new PgDialect().sqlToQuery(condition).sql
}

describe('statusCondition', () => {
  test('keeps completed anime out of the ongoing list', () => {
    const sql = renderStatus('ONGOING')
    expect(sql).toContain(`"anime"."status" is distinct from 'COMPLETED'`)
    expect(sql).toContain('latest_episode_at')
  })

  test('matches completed anime by status only', () => {
    const sql = renderStatus('COMPLETED')
    expect(sql).toContain('"anime"."status" =')
    expect(sql).not.toContain('latest_episode_at')
  })
})
