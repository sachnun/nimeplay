import { describe, expect, test, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({ env: {} }))
vi.mock('vinext/shims/request-context', () => ({ getRequestExecutionContext: () => null }))

const streamRoute = await import('./route')
const streamPathRoute = await import('./[...path]/route')

describe('stream route cache mode', () => {
  test('bypasses the shared response stage so range headers reach the handler', () => {
    expect(streamRoute.dynamic).toBe('force-dynamic')
    expect(streamPathRoute.dynamic).toBe('force-dynamic')
  })
})
