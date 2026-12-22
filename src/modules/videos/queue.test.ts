import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'

const state = vi.hoisted(() => ({
  execute: vi.fn(),
}))

vi.mock('@/server/db/client', () => ({
  db: () => ({ execute: state.execute }),
}))

const { enqueueBacklogVideoJobs, pickVideoFocusAnime } = await import('./queue')

describe('pickVideoFocusAnime', () => {
  beforeEach(() => {
    state.execute.mockReset()
  })

  test('returns the next anime to finish', async () => {
    state.execute.mockResolvedValue({ rows: [{ anime_id: 42 }] })

    await expect(pickVideoFocusAnime(100)).resolves.toBe(42)

    const rendered = new PgDialect().sqlToQuery(state.execute.mock.calls[0]?.[0] as SQL)
    expect(rendered.sql).toContain("type = 'video.ingest'")
    expect(rendered.sql).toContain('from episode_videos v')
    expect(rendered.sql).toContain('v.gphoto_media_key is not null')
    expect(rendered.sql).not.toContain("v.status = 'ready'")
    expect(rendered.sql).toContain('order by w.max_priority desc, has_ready desc, w.waiting asc, w.anime_id asc')
    expect(rendered.params).toContain(100)
  })

  test('returns null when no video jobs are waiting', async () => {
    state.execute.mockResolvedValue({ rows: [] })

    await expect(pickVideoFocusAnime()).resolves.toBeNull()
  })
})

describe('enqueueBacklogVideoJobs', () => {
  beforeEach(() => {
    state.execute.mockReset()
    state.execute.mockResolvedValue({ rows: [] })
  })

  test('keeps job deduplication and skips ready videos and active or cooled-down jobs', async () => {
    await enqueueBacklogVideoJobs()

    const rendered = new PgDialect().sqlToQuery(state.execute.mock.calls[0]?.[0] as SQL)
    expect(rendered.sql).toContain('v.gphoto_media_key is not null')
    expect(rendered.sql).toContain("j.status in ('active', 'done')")
    expect(rendered.sql).toContain("j.status = 'dead' and j.run_at > now()")
    expect(rendered.sql).toContain('on conflict (dedupe_key) where status in (\'waiting\', \'active\')')
    expect(rendered.sql).not.toContain('episode_videos.status')
    expect(rendered.sql).not.toContain('v.status')
  })
})
