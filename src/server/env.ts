export function envValue(name: string): string {
  const value = process.env[name]
  return value && value.length > 0 ? value : ''
}

export function requireEnv(name: string): string {
  const value = envValue(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}
