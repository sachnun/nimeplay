export const GPHOTO_SCOPE =
  'oauth2:openid https://www.googleapis.com/auth/mobileapps.native https://www.googleapis.com/auth/photos.native'

const AUTH_URL = 'https://android.googleapis.com/auth'
const PHOTOS_PACKAGE = 'com.google.android.apps.photos'
const PHOTOS_CERT_SHA1 = '24bb24c05e47e0aefa68a58a766179d9b613a600'
const TOKEN_SKEW_SECONDS = 60

export interface GphotoAuthData {
  androidId: string
  app: string
  clientSig: string
  callerPkg: string
  callerSig: string
  deviceCountry: string
  email: string
  gmsVersion: string
  lang: string
  oauth2Foreground: string
  sdkVersion: string
  service: string
  token: string
}

export interface GphotoAccessToken {
  value: string
  expiresAt: number
  scopes: string
}

const DEFAULTS = {
  app: PHOTOS_PACKAGE,
  clientSig: PHOTOS_CERT_SHA1,
  callerPkg: PHOTOS_PACKAGE,
  callerSig: PHOTOS_CERT_SHA1,
  deviceCountry: 'us',
  gmsVersion: '240913000',
  lang: 'en_US',
  oauth2Foreground: '1',
  sdkVersion: '28',
}

const KEY_MAP: Record<string, keyof GphotoAuthData> = {
  androidId: 'androidId',
  app: 'app',
  client_sig: 'clientSig',
  callerPkg: 'callerPkg',
  callerSig: 'callerSig',
  device_country: 'deviceCountry',
  Email: 'email',
  google_play_services_version: 'gmsVersion',
  lang: 'lang',
  oauth2_foreground: 'oauth2Foreground',
  sdk_version: 'sdkVersion',
  service: 'service',
  Token: 'token',
}

export function parseGphotoAuthData(raw: string): GphotoAuthData {
  const params = new URLSearchParams(raw.trim())
  const data: Partial<GphotoAuthData> = {}
  for (const [key, field] of Object.entries(KEY_MAP)) {
    const value = params.get(key)
    if (value !== null) data[field] = value
  }
  const missing = ['androidId', 'email', 'token'].filter(field => !data[field as keyof GphotoAuthData])
  if (missing.length > 0) throw new Error(`incomplete gphoto auth data, missing: ${missing.join(', ')}`)
  return { ...DEFAULTS, ...data } as GphotoAuthData
}

export interface TokenOptions {
  service?: string
  fetchFn?: typeof fetch
  nowSeconds?: number
}

export async function requestGphotoAccessToken(
  auth: GphotoAuthData,
  options: TokenOptions = {},
): Promise<GphotoAccessToken> {
  const form = new URLSearchParams({
    androidId: auth.androidId,
    app: auth.app,
    client_sig: auth.clientSig,
    callerPkg: auth.callerPkg,
    callerSig: auth.callerSig,
    device_country: auth.deviceCountry,
    Email: auth.email,
    google_play_services_version: auth.gmsVersion,
    lang: auth.lang,
    oauth2_foreground: auth.oauth2Foreground,
    sdk_version: auth.sdkVersion,
    service: options.service ?? GPHOTO_SCOPE,
    Token: auth.token,
  })
  const fetchFn = options.fetchFn ?? fetch
  const response = await fetchFn(AUTH_URL, {
    method: 'POST',
    headers: {
      'Accept-Encoding': 'gzip',
      app: auth.app,
      Connection: 'Keep-Alive',
      'Content-Type': 'application/x-www-form-urlencoded',
      device: auth.androidId,
      'User-Agent': 'GoogleAuth/1.4 (Pixel XL PQ2A.190205.001); gzip',
    },
    body: form.toString(),
  })
  const text = await response.text()
  if (response.status !== 200) throw new Error(`gphoto auth failed: HTTP ${response.status}`)
  const parsed: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const index = line.indexOf('=')
    if (index > 0) parsed[line.slice(0, index)] = line.slice(index + 1)
  }
  if (!parsed.Auth) throw new Error('gphoto auth rejected')
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  const expiry = Number(parsed.Expiry)
  return {
    value: parsed.Auth,
    expiresAt: Number.isFinite(expiry) && expiry > now ? expiry : now + 3600,
    scopes: parsed.grantedScopes ?? '',
  }
}

const tokenCache = new Map<string, GphotoAccessToken>()

export async function getGphotoAccessToken(
  authData: string,
  options: TokenOptions = {},
): Promise<GphotoAccessToken> {
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  const key = `${authData}\n${options.service ?? GPHOTO_SCOPE}`
  const cached = tokenCache.get(key)
  if (cached && cached.expiresAt > now + TOKEN_SKEW_SECONDS) return cached
  const token = await requestGphotoAccessToken(parseGphotoAuthData(authData), { ...options, nowSeconds: now })
  tokenCache.set(key, token)
  return token
}

export async function refreshGphotoAccessToken(authData: string, options: TokenOptions = {}): Promise<GphotoAccessToken> {
  const key = `${authData}\n${options.service ?? GPHOTO_SCOPE}`
  tokenCache.delete(key)
  return getGphotoAccessToken(authData, options)
}

export function clearGphotoTokenCache(): void {
  tokenCache.clear()
}
