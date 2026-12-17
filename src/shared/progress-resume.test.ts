import { describe, expect, test } from 'vitest'
import { resumeTarget } from '@/shared/progress-resume'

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

  test('treats the completion threshold as completed', () => {
    expect(resumeTarget({ ...base, currentTime: 87, duration: 100, latestEpisode: 12 })).toMatchObject({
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

  test('replays the last episode of a completed anime from the start', () => {
    expect(
      resumeTarget(
        { ...base, episodeNumber: 12, currentTime: 100, duration: 100, latestEpisode: 12 },
        { status: 'COMPLETED' },
      ),
    ).toEqual({
      episodeNumber: 12,
      label: 'Tonton ulang EP 12',
      progressPct: 0,
      replay: true,
    })
  })

  test('replays the last episode when the latest episode is unknown and the anime is completed', () => {
    expect(
      resumeTarget({ ...base, currentTime: 100, duration: 100 }, { status: 'COMPLETED' }),
    ).toMatchObject({
      episodeNumber: 3,
      label: 'Tonton ulang EP 3',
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
