import { describe, expect, test } from 'vitest'
import { createCtrCipher } from '@/server/crypto/cipher'

describe('createCtrCipher', () => {
  test('round-trips aes256Ctr with a 32 byte key', async () => {
    const key = new Uint8Array(32).fill(7)
    const iv = key.slice(0, 16)
    const data = new TextEncoder().encode('hydrax media payload')
    const cipher = createCtrCipher(key)
    const encrypted = await cipher.encrypt(iv, data)
    expect(encrypted).not.toEqual(data)
    expect(await cipher.decrypt(iv, encrypted)).toEqual(data)
  })

  test('round-trips aes128Ctr with a 16 byte key', async () => {
    const key = new Uint8Array(16).fill(3)
    const data = new TextEncoder().encode('mega block')
    const cipher = createCtrCipher(key)
    const encrypted = await cipher.encrypt(key, data)
    expect(await cipher.decrypt(key, encrypted)).toEqual(data)
  })
})
