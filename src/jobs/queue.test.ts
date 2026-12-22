import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'

const state = vi.hoisted(() => ({
  execute: vi.fn(),
}))

vi.mock('@/server/db/client', () => ({
  db: () => ({ execute: state.execute }),
}))

const { claim, classifyError } = await import('./queue')
const { MissingVideoError } = await import('@/modules/videos/errors')

describe('classifyError', () => {
  test('treats missing videos as permanent failures', () => {
    expect(classifyError(new MissingVideoError('episode_missing', 'episode not found at source'))).toBe('permanent')
    expect(classifyError(new MissingVideoError('mirrors_empty', 'source has no video mirrors'))).toBe('permanent')
  })
})

describe('claim', () => {
  beforeEach(() => {
    state.execute.mockReset()
    state.execute.mockResolvedValue({ rows: [] })
  })

  test('scopes claims to a focused anime', async () => {
    await claim('worker', 1, ['video.ingest'], undefined, 0, 42)

    const rendered = new PgDialect().sqlToQuery(state.execute.mock.calls[0]?.[0] as SQL)
    expect(rendered.sql).toContain("payload->>'animeId' = $")
    expect(rendered.params).toContain('42')
  })

  test('keeps the query unfiltered when no anime is focused', async () => {
    await claim('worker', 1, ['video.ingest'], undefined, 0)

    const rendered = new PgDialect().sqlToQuery(state.execute.mock.calls[0]?.[0] as SQL)
    expect(rendered.sql).not.toContain("payload->>'animeId' = $")
  })
})
