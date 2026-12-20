import { describe, expect, test } from 'vitest'
import { hasNewEpisode, resumeTarget } from '@/shared/progress-resume'

const base = {
  malId: 21,
  episodeNumber: 3,
  updatedAt: 1_700_000_000_000,
}

describe('resumeTarget', () => {
  test('resumes an in-progress episode from its saved position', () => {
    expect(resumeTarget({ ...base, currentTime: 50, duration: 100, latestEpisode: 12 })).toEqual({
      episodeNumber: 3,
      label: 'Lanjutkan EP 3',
      progressPct: 50,
      replay: false,
    })
  })

  test('moves a completed episode to the next episode from the start', () => {
    expect(resumeTarget({ ...base, currentTime: 100, duration: 100, latestEpisode: 12 })).toEqual({
      episodeNumber: 4,
      label: 'Lanjutkan EP 4',
      progressPct: 0,
      replay: false,
    })
  })

  test('treats exiting during the ending credits as completed', () => {
    expect(resumeTarget({ ...base, currentTime: 85, duration: 100, latestEpisode: 12 })).toMatchObject({
      episodeNumber: 4,
      progressPct: 0,
    })
  })

  test('uses the latest catalog episode when deciding the next episode', () => {
    expect(
      resumeTarget(
        { ...base, episodeNumber: 12, currentTime: 100, duration: 100, latestEpisode: 12 },
        { status: 'ONGOING', latestEpisode: 13 },
      ),
    ).toEqual({
      episodeNumber: 13,
      label: 'Lanjutkan EP 13',
      progressPct: 0,
      replay: false,
    })
  })

  test('keeps the progress full for an ongoing anime at its latest episode', () => {
    expect(
      resumeTarget(
        { ...base, episodeNumber: 12, currentTime: 100, duration: 100, latestEpisode: 12 },
        { status: 'ONGOING' },
      ),
    ).toEqual({
      episodeNumber: 12,
      label: 'Lanjutkan EP 12',
      progressPct: 100,
      replay: false,
    })
  })

  test('replays a completed anime from episode one', () => {
    expect(
      resumeTarget(
        { ...base, episodeNumber: 12, currentTime: 100, duration: 100, latestEpisode: 12 },
        { status: 'COMPLETED' },
      ),
    ).toEqual({
      episodeNumber: 1,
      label: 'Tonton ulang EP 1',
      progressPct: 0,
      replay: true,
    })
  })

  test('replays from episode one when the latest episode is unknown and the anime is completed', () => {
    expect(
      resumeTarget({ ...base, currentTime: 100, duration: 100 }, { status: 'COMPLETED' }),
    ).toMatchObject({
      episodeNumber: 1,
      label: 'Tonton ulang EP 1',
      progressPct: 0,
      replay: true,
    })
  })

  test('starts an unstarted episode from zero', () => {
    expect(resumeTarget({ ...base, currentTime: 0, duration: 1, latestEpisode: 12 })).toEqual({
      episodeNumber: 3,
      label: 'Lanjutkan EP 3',
      progressPct: 0,
      replay: false,
    })
  })
})

describe('hasNewEpisode', () => {
  const baseProgress = { episodeNumber: 11, latestEpisode: 11 }

  test('flags an episode released after the last saved progress', () => {
    expect(hasNewEpisode(baseProgress, 12)).toBe(true)
  })

  test('clears once the latest episode has been watched', () => {
    expect(hasNewEpisode({ episodeNumber: 12, latestEpisode: 12 }, 12)).toBe(false)
  })

  test('clears when the watched episode is ahead of the saved latest snapshot', () => {
    expect(hasNewEpisode({ episodeNumber: 12, latestEpisode: 11 }, 12)).toBe(false)
  })

  test('hides the flag without progress or a latest episode snapshot', () => {
    expect(hasNewEpisode(undefined, 12)).toBe(false)
    expect(hasNewEpisode({ episodeNumber: 11 }, 12)).toBe(false)
    expect(hasNewEpisode(baseProgress, Number.NaN)).toBe(false)
  })
})
