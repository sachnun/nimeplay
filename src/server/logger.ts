import { Logger } from 'effect'
import pc from 'picocolors'
import { envFlag } from '@/server/config'

type Fields = Record<string, unknown>

export type Level = 'info' | 'ok' | 'warn' | 'error'

const COLORS = {
  info: pc.cyan,
  ok: pc.green,
  warn: pc.yellow,
  error: pc.red,
} as const

function verbose(): boolean {
  return envFlag('LOG_VERBOSE', true)
}

function color(): boolean {
  return envFlag('GITHUB_ACTIONS', false) || Boolean(process.stdout?.isTTY)
}

export function emit(level: Level, message: string, fields?: Fields): void {
  if (!verbose() && level === 'info') return
  const line = fields ? `${message} ${JSON.stringify(fields)}` : message
  const text = color() ? COLORS[level](line) : line
  if (level === 'error') console.error(text)
  else console.log(text)
}

export function log(message: string, fields?: Fields): void {
  emit('info', message, fields)
}

export function ok(message: string, fields?: Fields): void {
  emit('ok', message, fields)
}

export function warn(message: string, fields?: Fields): void {
  emit('warn', message, fields)
}

const LEVELS: Record<string, Level> = {
  all: 'info',
  trace: 'info',
  debug: 'info',
  info: 'info',
  warn: 'warn',
  error: 'error',
  fatal: 'error',
  none: 'info',
}

function render(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

const ProjectLogger = Logger.make(({ message, logLevel }) => {
  const text = Array.isArray(message) ? message.map(render).join(' ') : render(message)
  emit(LEVELS[String(logLevel).toLowerCase()] ?? 'info', text)
})

export const LoggerLive = Logger.layer([ProjectLogger])
