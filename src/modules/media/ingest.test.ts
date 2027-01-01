import { beforeEach, describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  fetchRemoteMedia: vi.fn(),
  storeMedia: vi.fn(),
  warn: vi.fn(),
}))

vi.mock('@/server/db/client', () => ({
  db: () => ({ select: state.select, insert: state.insert }),
}))
vi.mock('@/server/logger', () => ({ warn: state.warn }))
vi.mock('./remote', () => ({
  fetchRemoteMedia: state.fetchRemoteMedia,
  storeMedia: state.storeMedia,
}))

const { ingestMedia } = await import('./ingest')

function mockExisting(rows: { sourceUrl: string; key: string }[]) {
  state.select.mockReturnValue({
    from: () => ({ where: async () => rows }),
  })
}

function mockInsertReturning(rows: { key: string }[]) {
  const returning = vi.fn(async () => rows)
  const onConflictDoNothing = vi.fn(async () => undefined)
  const onConflictDoUpdate = vi.fn(() => ({ returning }))
  const values = vi.fn(() => ({ onConflictDoUpdate, onConflictDoNothing }))
  state.insert.mockReturnValue({ values })
  return { values, onConflictDoUpdate, onConflictDoNothing, returning }
}

describe('ingestMedia', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.fetchRemoteMedia.mockResolvedValue({ contentType: 'image/jpeg', bytes: new ArrayBuffer(4) })
    state.storeMedia.mockResolvedValue(undefined)
  })

  test('reuses an existing media key without fetching again', async () => {
    mockExisting([{ sourceUrl: 'https://cdn.example/poster.jpg', key: 'posters/existing.webp' }])

    const keys = await ingestMedia([{ key: 'posters/local.webp', sourceUrl: 'https://cdn.example/poster.jpg' }])

    expect(keys.get('https://cdn.example/poster.jpg')).toBe('posters/existing.webp')
    expect(state.fetchRemoteMedia).not.toHaveBeenCalled()
    expect(state.storeMedia).not.toHaveBeenCalled()
    expect(state.insert).not.toHaveBeenCalled()
  })

  test('returns the winning key when another worker inserts the source URL first', async () => {
    mockExisting([])
    const { values, onConflictDoUpdate } = mockInsertReturning([{ key: 'posters/winner.webp' }])

    const keys = await ingestMedia([{ key: 'posters/loser.webp', sourceUrl: 'https://cdn.example/poster.jpg' }])

    expect(keys.get('https://cdn.example/poster.jpg')).toBe('posters/winner.webp')
    expect(state.storeMedia).toHaveBeenCalledWith('posters/loser.webp', expect.any(ArrayBuffer), 'image/jpeg')
    expect(values).toHaveBeenCalledWith({ key: 'posters/loser.webp', sourceUrl: 'https://cdn.example/poster.jpg' })
    expect(onConflictDoUpdate).toHaveBeenCalledTimes(1)
    expect(state.warn).not.toHaveBeenCalled()
  })

  test('falls back to the remote url when the media insert fails', async () => {
    mockExisting([])
    const returning = vi.fn(async () => [])
    const fallbackValues = vi.fn(() => ({ onConflictDoNothing: async () => undefined }))
    state.insert
      .mockReturnValueOnce({
        values: () => ({
          onConflictDoUpdate: () => ({ returning }),
        }),
      })
      .mockReturnValueOnce({ values: fallbackValues })

    const keys = await ingestMedia([{ key: 'posters/failed.webp', sourceUrl: 'https://cdn.example/poster.jpg' }])

    expect(keys.get('https://cdn.example/poster.jpg')).toBe('https://cdn.example/poster.jpg')
    expect(state.warn).toHaveBeenCalledWith('[ingest] failed posters/failed.webp', {
      error: 'media upsert returned no row',
    })
    expect(fallbackValues).toHaveBeenCalledWith({
      key: 'https://cdn.example/poster.jpg',
      sourceUrl: 'fallback:https://cdn.example/poster.jpg',
    })
  })
})
