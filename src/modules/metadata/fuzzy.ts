function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

function jaro(a: string, b: string): number {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const aMatch = Array.from({ length: a.length }, () => false)
  const bMatch = Array.from({ length: b.length }, () => false)
  let matches = 0
  for (let i = 0; i < a.length; i++) {
    const start = Math.max(0, i - window)
    const end = Math.min(i + window + 1, b.length)
    for (let j = start; j < end; j++) {
      if (bMatch[j] || a[i] !== b[j]) continue
      aMatch[i] = true
      bMatch[j] = true
      matches++
      break
    }
  }
  if (matches === 0) return 0
  let transpositions = 0
  let k = 0
  for (let i = 0; i < a.length; i++) {
    if (!aMatch[i]) continue
    while (!bMatch[k]) k++
    if (a[i] !== b[k]) transpositions++
    k++
  }
  transpositions /= 2
  return (matches / a.length + matches / b.length + (matches - transpositions) / matches) / 3
}

export function jaroWinkler(a: string, b: string, prefixScale = 0.1, maxPrefix = 4): number {
  const base = jaro(a, b)
  if (base < 0.7) return base
  let prefix = 0
  const max = Math.min(maxPrefix, a.length, b.length)
  while (prefix < max && a[prefix] === b[prefix]) prefix++
  return base + prefix * prefixScale * (1 - base)
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j)
  const at = (index: number): number => dp[index] ?? 0
  for (let i = 1; i <= a.length; i++) {
    let prev = at(0)
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = at(j)
      dp[j] = Math.min(at(j) + 1, at(j - 1) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return at(b.length)
}

function damerauLevenshtein(a: string, b: string): number {
  const rows = a.length + 1
  const cols = b.length + 1
  const d: number[][] = Array.from({ length: rows }, () => Array.from<number>({ length: cols }).fill(0))
  const at = (i: number, j: number): number => d[i]?.[j] ?? 0
  const set = (i: number, j: number, value: number): void => {
    const row = d[i]
    if (row) row[j] = value
  }
  for (let i = 0; i < rows; i++) set(i, 0, i)
  for (let j = 0; j < cols; j++) set(0, j, j)
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, at(i - 2, j - 2) + 1)
      }
      set(i, j, value)
    }
  }
  return at(a.length, b.length)
}

function normalizedDamerau(a: string, b: string): number {
  const longest = Math.max(a.length, b.length)
  if (longest === 0) return 1
  return 1 - damerauLevenshtein(a, b) / longest
}

export function tokenSetRatio(a: string, b: string): number {
  const aTokens = tokens(a)
  const bTokens = tokens(b)
  if (aTokens.length === 0 || bTokens.length === 0) return normalizedDamerau(a, b)
  const aSet = new Set(aTokens)
  const bSet = new Set(bTokens)
  const inter = [...aSet].filter(token => bSet.has(token)).toSorted()
  const aOnly = [...aSet].filter(token => !bSet.has(token)).toSorted()
  const bOnly = [...bSet].filter(token => !aSet.has(token)).toSorted()
  const t0 = inter.join(' ')
  const t1 = [...inter, ...aOnly].join(' ')
  const t2 = [...inter, ...bOnly].join(' ')
  return Math.max(normalizedDamerau(t0, t1), normalizedDamerau(t0, t2), normalizedDamerau(t1, t2))
}
