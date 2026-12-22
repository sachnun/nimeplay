import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'

const MARKER = '# nimeplay-pre-commit'
const HOOK = `#!/bin/sh
${MARKER}
[ -n "$CI" ] && exit 0
command -v npx >/dev/null 2>&1 || exit 0
exec npx --no-install oxlint .
`

function hooksDir(): string | null {
  try {
    const path = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return path || null
  } catch {
    return null
  }
}

const dir = hooksDir()
if (!dir) {
  console.log('hooks: not a git repository, skipping')
  process.exit(0)
}

const target = join(dir, 'pre-commit')
mkdirSync(dirname(target), { recursive: true })

if (existsSync(target)) {
  const current = readFileSync(target, 'utf8')
  if (!current.includes(MARKER)) {
    console.log(`hooks: ${target} already exists and is not managed by nimeplay, leaving it alone`)
    process.exit(0)
  }
}

writeFileSync(target, HOOK)
chmodSync(target, 0o755)
console.log(`hooks: installed pre-commit lint at ${target}`)
