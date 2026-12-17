import { describe, expect, test } from 'vitest'
import { animePath, episodePath } from '@/shared/navigation'

describe('route paths', () => {
  test('builds anime detail and episode paths', () => {
    expect(animePath(52991)).toBe('/anime/52991')
    expect(episodePath(52991, 3)).toBe('/anime/52991/3')
  })
})
