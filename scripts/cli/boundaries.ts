import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = 'src'
const CLIENT_DIRS = new Set(['components', 'hooks', 'player', 'shared'])
const SERVER_IMPORTS = ['@/server/', '@/jobs/']
const UI_IMPORTS = ['@/app/', '@/components/', '@/player/', '@/hooks/']

interface Violation {
  file: string
  specifier: string
  rule: string
}

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

const specifierRe = /(?:from\s+|import\()(['"])([^'"]+)\1/g

const violations: Violation[] = []
const files = walk(SRC)

for (const file of files) {
  const rel = relative(SRC, file).split('\\').join('/')
  const top = rel.split('/')[0]
  const content = readFileSync(file, 'utf8')

  for (const match of content.matchAll(specifierRe)) {
    const specifier = match[2]

    if (CLIENT_DIRS.has(top) && SERVER_IMPORTS.some(prefix => specifier.startsWith(prefix))) {
      violations.push({ file: `src/${rel}`, specifier, rule: 'client code must stay free of server imports' })
    }

    const isUiFree = top === 'server' || top === 'modules' || top === 'actions'
    if (isUiFree && UI_IMPORTS.some(prefix => specifier.startsWith(prefix))) {
      violations.push({ file: `src/${rel}`, specifier, rule: `${top} layer must not depend on UI or routes` })
    }

    if (!rel.startsWith('app/') && specifier.startsWith('@/app/')) {
      violations.push({ file: `src/${rel}`, specifier, rule: 'routes are entry points only' })
    }
  }
}

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`${violation.file}: ${violation.specifier} - ${violation.rule}`)
  }
  console.error(`\n${violations.length} boundary violation(s)`)
  process.exit(1)
}

console.log(`boundaries ok (${files.length} files)`)
