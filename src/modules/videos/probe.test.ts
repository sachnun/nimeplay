import { describe, expect, test } from 'vitest'
import { compareProbes, parseFfprobeOutput, selectBestProbe, type FfprobeOutput } from './probe'

const baseOutput: FfprobeOutput = {
  streams: [
    { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, avg_frame_rate: '24000/1001' },
    { codec_type: 'audio', codec_name: 'aac' },
  ],
  format: { duration: '100', size: '5000000' },
}

describe('ffprobe parsing', () => {
  test('parses video metadata and computes bitrate from size', () => {
    const probe = parseFfprobeOutput(baseOutput)
    expect(probe).toEqual({
      width: 1280,
      height: 720,
      bitrateKbps: 400,
      durationMs: 100_000,
      sizeBytes: 5_000_000,
      videoCodec: 'h264',
      audioCodec: 'aac',
      fps: 23.976,
      qualityLabel: '720p',
    })
  })

  test('prefers stream bitrate when format bitrate is missing', () => {
    const probe = parseFfprobeOutput({
      streams: [{ codec_type: 'video', codec_name: 'hevc', width: 1920, height: 1080, bit_rate: '3500000' }],
      format: { duration: '60' },
    })
    expect(probe?.bitrateKbps).toBe(3500)
    expect(probe?.audioCodec).toBeNull()
  })

  test('ignores attached cover art and rejects missing streams', () => {
    expect(
      parseFfprobeOutput({
        streams: [
          { codec_type: 'video', width: 100, height: 100, disposition: { attached_pic: 1 } },
          { codec_type: 'audio', codec_name: 'aac' },
        ],
        format: { duration: '10', size: '1000' },
      }),
    ).toBeNull()
    expect(parseFfprobeOutput('not json')).toBeNull()
    expect(parseFfprobeOutput({ streams: [], format: {} })).toBeNull()
  })

  test('chooses the highest resolution then highest bitrate', () => {
    const low = parseFfprobeOutput(baseOutput)
    const high = parseFfprobeOutput({
      streams: [{ codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 }],
      format: { duration: '100', size: '10000000' },
    })
    const sameResHigher = parseFfprobeOutput({
      streams: [{ codec_type: 'video', codec_name: 'h264', width: 1280, height: 720 }],
      format: { duration: '100', size: '8000000' },
    })
    if (!low || !high || !sameResHigher) throw new Error('missing probe')
    expect(compareProbes(high, low)).toBeGreaterThan(0)
    expect(compareProbes(sameResHigher, low)).toBeGreaterThan(0)
    expect(selectBestProbe([{ probe: low }, { probe: high }, { probe: sameResHigher }])?.probe).toBe(high)
  })
})
