import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { parseFfprobeOutput, type FfprobeOutput, type VideoProbe } from './probe'

const run = promisify(execFile)

export async function ffprobeFile(path: string): Promise<VideoProbe> {
  const info = await stat(path)
  if (!info.isFile() || info.size <= 0) throw new Error('downloaded file is empty')
  const { stdout } = await run(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path],
    { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
  )
  const parsed = JSON.parse(stdout) as FfprobeOutput
  parsed.format = { ...parsed.format, size: info.size }
  const probe = parseFfprobeOutput(parsed)
  if (!probe) throw new Error('ffprobe found no usable video stream')
  if (probe.sizeBytes <= 0) probe.sizeBytes = info.size
  return probe
}
