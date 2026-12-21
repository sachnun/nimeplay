import { describe, expect, test } from 'vitest'
import {
  limitPartial,
  normalizeRange,
  parseRange,
  rangedResponse,
  sliceBody,
} from '@/modules/media/media-range'

function bodyOf(...chunks: number[][]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new Uint8Array(chunk))
      controller.close()
    },
  })
}

async function bytesOf(stream: ReadableStream<Uint8Array>): Promise<number[]> {
  return Array.from(new Uint8Array(await new Response(stream).arrayBuffer()))
}

function required<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) throw new Error(`missing ${label}`)
  return value
}

describe('parseRange', () => {
  test('parses open and closed byte ranges', () => {
    expect(parseRange('bytes=10-')).toEqual({ start: 10, end: null })
    expect(parseRange('bytes=10-20')).toEqual({ start: 10, end: 20 })
    expect(parseRange('bytes=5-5')).toEqual({ start: 5, end: 5 })
  })

  test('rejects missing and invalid ranges', () => {
    expect(parseRange(undefined)).toBeNull()
    expect(parseRange('items=0-1')).toBeNull()
    expect(parseRange('bytes=-5')).toBeNull()
    expect(parseRange('bytes=20-10')).toBeNull()
    expect(parseRange('bytes=abc-5')).toBeNull()
  })
})

describe('normalizeRange', () => {
  test('leaves valid closed ranges inside the window untouched', () => {
    expect(normalizeRange('bytes=10-20', 100)).toBe('bytes=10-20')
  })

  test('caps open ended and oversized ranges to the window', () => {
    expect(normalizeRange('bytes=10-', 100)).toBe('bytes=10-109')
    expect(normalizeRange('bytes=10-500', 100)).toBe('bytes=10-109')
  })

  test('passes through unparsable ranges and missing values', () => {
    expect(normalizeRange(undefined)).toBeUndefined()
    expect(normalizeRange('weird')).toBe('weird')
  })
})

describe('sliceBody', () => {
  test('returns null without an upstream body', () => {
    expect(sliceBody(null, 0, 10)).toBeNull()
  })

  test('skips across chunks and stops after the requested byte count', async () => {
    const stream = required(sliceBody(bodyOf([1, 2, 3], [4, 5, 6], [7, 8, 9]), 2, 4), 'slice stream')
    expect(await bytesOf(stream)).toEqual([3, 4, 5, 6])
  })

  test('closes cleanly when the upstream is shorter than requested', async () => {
    const stream = required(sliceBody(bodyOf([1, 2], [3]), 1, 10), 'slice stream')
    expect(await bytesOf(stream)).toEqual([2, 3])
  })
})

describe('limitPartial', () => {
  test('trims a 206 response wider than the window', async () => {
    const response = new Response(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), {
      status: 206,
      headers: {
        'content-range': 'bytes 0-7/100',
        'content-length': '8',
      },
    })

    const limited = required(limitPartial(response, 4, 'video/mp4'), 'limited response')

    expect(limited.status).toBe(206)
    expect(limited.headers.get('content-range')).toBe('bytes 0-3/100')
    expect(limited.headers.get('content-length')).toBe('4')
    expect(limited.headers.get('content-type')).toBe('video/mp4')
    expect(await bytesOf(required(limited.body, 'limited body'))).toEqual([1, 2, 3, 4])
  })

  test('returns null when the response already fits the window', () => {
    const response = new Response(new Uint8Array(4), {
      status: 206,
      headers: { 'content-range': 'bytes 0-3/100', 'content-length': '4' },
    })
    expect(limitPartial(response, 4, 'video/mp4')).toBeNull()
  })

  test('returns null without a usable content range or body', () => {
    expect(limitPartial(new Response(new Uint8Array(4), { status: 206 }), 2, null)).toBeNull()
    expect(
      limitPartial(
        new Response(null, { status: 206, headers: { 'content-range': 'bytes 0-7/100' } }),
        2,
        null,
      ),
    ).toBeNull()
  })
})

describe('rangedResponse', () => {
  test('slices an open range against the total size', async () => {
    const response = new Response(new Uint8Array([10, 11, 12, 13, 14]), { status: 200 })

    const ranged = required(rangedResponse(response, { start: 1, end: null }, 5, 'video/mp4'), 'ranged response')

    expect(ranged.status).toBe(206)
    expect(ranged.headers.get('content-range')).toBe('bytes 1-4/5')
    expect(ranged.headers.get('content-length')).toBe('4')
    expect(await bytesOf(required(ranged.body, 'ranged body'))).toEqual([11, 12, 13, 14])
  })

  test('clamps the end to the total size', async () => {
    const response = new Response(new Uint8Array([10, 11, 12]), { status: 200 })

    const ranged = required(rangedResponse(response, { start: 1, end: 99 }, 3, null), 'ranged response')

    expect(ranged.headers.get('content-range')).toBe('bytes 1-2/3')
    expect(ranged.headers.get('content-type')).toBe('application/octet-stream')
    expect(await bytesOf(required(ranged.body, 'ranged body'))).toEqual([11, 12])
  })

  test('rejects ranges outside the total size', () => {
    expect(rangedResponse(new Response(new Uint8Array(3)), { start: 3, end: null }, 3, null)).toBeNull()
    expect(rangedResponse(new Response(new Uint8Array(3)), { start: 2, end: 1 }, 3, null)).toBeNull()
    expect(rangedResponse(new Response(null, { status: 200 }), { start: 0, end: 1 }, 3, null)).toBeNull()
  })
})
