import { envUrl } from '@/server/config'
import { envValue } from '@/server/env'

const PROXY_FALLBACK = 'https://unroxy.koyeb.app'
const DEFAULT_POOL_FALLBACK = 'sg'
const POOL_OVERRIDES: [string, string][] = [
  ['sokuja.net', 'pl'],
  ['sokuja.uk', 'pl'],
]
const BYPASS_HOSTS = ['myanimelist.net', 'malcdn.com', 'mega.nz', 'mega.co.nz', 'github.io']
const NO_REGION_HOSTS = ['anilist.co']

let enabled = false

export function enableProxy(): void {
  enabled = true
}

function matches(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`)
}

export function proxyUrl(input: string, force = false): string {
  if (!enabled && !force) return input
  let host: string
  try {
    host = new URL(input).hostname
  } catch {
    return input
  }
  const proxy = envUrl('PROXY_BASE_URL', PROXY_FALLBACK)
  if (BYPASS_HOSTS.some(suffix => matches(host, suffix))) return input
  if (NO_REGION_HOSTS.some(suffix => matches(host, suffix))) return `${proxy}/${input}`
  const pool =
    POOL_OVERRIDES.find(([suffix]) => matches(host, suffix))?.[1] ?? (envValue('PROXY_DEFAULT_POOL') || DEFAULT_POOL_FALLBACK)
  return `${proxy}/${pool}/${input}`
}

export function proxyFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetch(proxyUrl(input), init)
}
