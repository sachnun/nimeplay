import { describe, expect, test } from 'bun:test'
import { findBestCandidate, resolveDirection, type SpatialNode, type SpatialRect } from './spatial-navigation'

function rect(left: number, top: number, width = 100, height = 100): SpatialRect {
  return { left, top, right: left + width, bottom: top + height }
}

function node(name: string, left: number, top: number, width = 100, height = 100): SpatialNode<string> {
  return { value: name, rect: rect(left, top, width, height) }
}

describe('resolveDirection', () => {
  test('maps arrow keys to directions', () => {
    expect(resolveDirection('ArrowUp')).toBe('up')
    expect(resolveDirection('ArrowDown')).toBe('down')
    expect(resolveDirection('ArrowLeft')).toBe('left')
    expect(resolveDirection('ArrowRight')).toBe('right')
  })

  test('ignores other keys', () => {
    expect(resolveDirection('Enter')).toBeNull()
    expect(resolveDirection('Escape')).toBeNull()
    expect(resolveDirection('a')).toBeNull()
  })
})

describe('findBestCandidate', () => {
  const origin = rect(100, 100)
  const nodes = [node('right', 220, 100), node('left', -20, 100), node('down', 100, 220), node('up', 100, -20)]

  test('picks the neighbour in each direction', () => {
    expect(findBestCandidate(origin, nodes, 'right')).toBe('right')
    expect(findBestCandidate(origin, nodes, 'left')).toBe('left')
    expect(findBestCandidate(origin, nodes, 'down')).toBe('down')
    expect(findBestCandidate(origin, nodes, 'up')).toBe('up')
  })

  test('prefers an aligned candidate over a diagonal one', () => {
    const aligned = node('aligned', 220, 100)
    const diagonal = node('diagonal', 180, 140)
    expect(findBestCandidate(origin, [diagonal, aligned], 'right')).toBe('aligned')
  })

  test('falls back to a slightly diagonal candidate', () => {
    expect(findBestCandidate(origin, [node('lower-right', 200, 130)], 'right')).toBe('lower-right')
  })

  test('ignores far diagonal candidates outside the direction cone', () => {
    const farBelow = node('far-below', 1160, 520, 100, 40)
    const originChip = rect(1100, 20, 100, 40)
    expect(findBestCandidate(originChip, [farBelow], 'right')).toBeNull()
  })

  test('ignores diagonal candidates far on the cross axis', () => {
    expect(findBestCandidate(origin, [node('far-corner', 260, 260)], 'right')).toBeNull()
  })

  test('returns null when nothing lies in that direction', () => {
    expect(findBestCandidate(origin, [node('left', -20, 100)], 'right')).toBeNull()
  })
})
