import { warn, ok } from '@/server/logger'

const GITHUB_API = 'https://api.github.com'
const REPO = 'sachnun/nimeplay'
const WORKFLOW = 'ingest.yml'
const REF = 'main'
const DEFAULT_ATTEMPTS = 3
const RETRY_DELAY_MS = 5_000
const REQUEST_TIMEOUT_MS = 10_000

export interface CronTriggerEnv {
  GITHUB_CRON_TOKEN?: string
}

export interface DispatchOptions {
  fetchFn?: typeof fetch
  attempts?: number
  retryDelayMs?: number
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function dispatchOnce(token: string, fetchFn: typeof fetch): Promise<{ ok: boolean; detail: string }> {
  try {
    const response = await fetchFn(`${GITHUB_API}/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'nimeplay-cron-worker',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify({ ref: REF }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (response.ok) return { ok: true, detail: '' }
    const body = (await response.text()).slice(0, 200)
    return { ok: false, detail: `HTTP ${response.status} ${body}`.trim() }
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) }
  }
}

export async function dispatchCatalogCron(
  env: CronTriggerEnv,
  options: DispatchOptions = {},
): Promise<boolean> {
  const token = env.GITHUB_CRON_TOKEN ?? process.env.GITHUB_CRON_TOKEN ?? ''
  if (!token) {
    warn('[cron-trigger] GITHUB_CRON_TOKEN is not set')
    return false
  }
  const fetchFn = options.fetchFn ?? fetch
  const attempts = options.attempts ?? DEFAULT_ATTEMPTS
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS
  let detail = ''
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = await dispatchOnce(token, fetchFn)
    if (result.ok) {
      ok('[cron-trigger] dispatched', { repo: REPO, workflow: WORKFLOW, attempt })
      return true
    }
    detail = result.detail
    if (attempt < attempts) await sleep(retryDelayMs)
  }
  warn('[cron-trigger] dispatch failed', { repo: REPO, workflow: WORKFLOW, attempts, detail })
  return false
}
