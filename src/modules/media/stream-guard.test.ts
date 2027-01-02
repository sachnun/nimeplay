import { describe, expect, test } from 'vitest'
import { allowsStreamRequest } from '@/modules/media/stream-guard'

function request(headers: Record<string, string> = {}): Request {
  return new Request('https://nimeplay.web.id/media/stream/token.mp4', { headers })
}

describe('allowsStreamRequest', () => {
  test('allows same-origin video and hls segment requests', () => {
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'same-origin',
          'sec-fetch-mode': 'no-cors',
          'sec-fetch-dest': 'video',
        }),
      ),
    ).toBe(true)
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'same-origin',
          'sec-fetch-mode': 'cors',
          'sec-fetch-dest': 'empty',
        }),
      ),
    ).toBe(true)
  })

  test('blocks direct tab navigation and pasted stream urls', () => {
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'none',
          'sec-fetch-mode': 'navigate',
          'sec-fetch-dest': 'document',
        }),
      ),
    ).toBe(false)
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'same-origin',
          'sec-fetch-mode': 'navigate',
          'sec-fetch-dest': 'document',
        }),
      ),
    ).toBe(false)
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'same-origin',
          'sec-fetch-dest': 'document',
        }),
      ),
    ).toBe(false)
  })

  test('blocks cross-site hotlinking', () => {
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'cross-site',
          'sec-fetch-mode': 'no-cors',
          'sec-fetch-dest': 'video',
        }),
      ),
    ).toBe(false)
    expect(
      allowsStreamRequest(
        request({
          'sec-fetch-site': 'same-site',
          'sec-fetch-mode': 'cors',
          'sec-fetch-dest': 'empty',
        }),
      ),
    ).toBe(false)
  })

  test('allows requests from players that omit fetch metadata', () => {
    expect(allowsStreamRequest(request())).toBe(true)
  })
})
