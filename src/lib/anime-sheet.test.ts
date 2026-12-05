import { describe, expect, test } from 'bun:test'
import { ANIME_SHEET_DETAIL_RE, isAnimeSheetDevice, isSheetPath, readSheetId, sheetHistoryState } from './anime-sheet'

describe('ANIME_SHEET_DETAIL_RE', () => {
  test('matches anime detail paths', () => {
    expect(ANIME_SHEET_DETAIL_RE.test('/anime/5')).toBe(true)
    expect(ANIME_SHEET_DETAIL_RE.test('/anime/5/')).toBe(true)
    expect(ANIME_SHEET_DETAIL_RE.test('/anime/12345')).toBe(true)
  })

  test('ignores episode and other paths', () => {
    expect(ANIME_SHEET_DETAIL_RE.test('/anime/5/1')).toBe(false)
    expect(ANIME_SHEET_DETAIL_RE.test('/genre/action')).toBe(false)
    expect(ANIME_SHEET_DETAIL_RE.test('/')).toBe(false)
  })
})

describe('readSheetId', () => {
  test('reads a positive integer id', () => {
    expect(readSheetId(sheetHistoryState(12))).toBe(12)
    expect(readSheetId({ animeSheet: 7, __NA: true })).toBe(7)
  })

  test('ignores missing or invalid ids', () => {
    expect(readSheetId(null)).toBe(0)
    expect(readSheetId(undefined)).toBe(0)
    expect(readSheetId({})).toBe(0)
    expect(readSheetId({ animeSheet: 0 })).toBe(0)
    expect(readSheetId({ animeSheet: -3 })).toBe(0)
    expect(readSheetId({ animeSheet: 1.5 })).toBe(0)
    expect(readSheetId({ animeSheet: '9' })).toBe(0)
  })
})

describe('isSheetPath', () => {
  test('keeps the sheet on its own detail and episode paths', () => {
    expect(isSheetPath(5, '/anime/5')).toBe(true)
    expect(isSheetPath(5, '/anime/5/')).toBe(true)
    expect(isSheetPath(5, '/anime/5/12')).toBe(true)
  })

  test('releases the sheet on other paths', () => {
    expect(isSheetPath(5, '/')).toBe(false)
    expect(isSheetPath(5, '/action')).toBe(false)
    expect(isSheetPath(5, '/anime/55')).toBe(false)
    expect(isSheetPath(5, '/anime/6/1')).toBe(false)
    expect(isSheetPath(0, '/anime/0')).toBe(false)
  })
})

describe('isAnimeSheetDevice', () => {
  test('returns false without window', () => {
    expect(isAnimeSheetDevice()).toBe(false)
  })
})
