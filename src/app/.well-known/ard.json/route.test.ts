import { describe, expect, test } from 'vitest'
import { GET } from './route'

describe('ARD manifest route', () => {
  test('returns a valid ARD manifest with discovery entries', async () => {
    const response = GET()
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')

    const manifest = (await response.json()) as {
      specVersion: string
      host: { displayName: string }
      entries: { identifier: string; type: string; url?: string; representativeQueries?: string[] }[]
    }
    expect(manifest.specVersion).toBe('1.0')
    expect(manifest.host.displayName).toBe('Nimeplay')
    expect(manifest.entries.length).toBeGreaterThan(0)
    for (const entry of manifest.entries) {
      expect(entry.identifier).toMatch(/^urn:air:nimeplay\.web\.id:/)
      expect(entry.type).toContain('/')
      expect(entry.url).toMatch(/^https:\/\/nimeplay\.web\.id\//)
      expect(entry.representativeQueries?.length).toBeGreaterThanOrEqual(2)
    }
  })
})
