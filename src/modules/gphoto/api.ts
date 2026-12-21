import { getGphotoAccessToken, parseGphotoAuthData, type GphotoAuthData } from './auth'
import { Writer, decodeFields, getBytes, getString } from './protobuf'

const ANDROID_API_VERSION = 28
const CLIENT_VERSION_CODE = 49029607
const MODEL = 'Pixel XL'
const MAKE = 'Google'
const PHOTOSDATA = 'https://photosdata-pa.googleapis.com/6439526531001121323'
const UPLOAD_BASE = 'https://photos.googleapis.com/data/upload/uploadmedia/interactive'

const RPC = {
  commitUpload: `${PHOTOSDATA}/16538846908252377752`,
  findByHash: `${PHOTOSDATA}/5084965799730810217`,
}

const EXT_HEADERS = {
  'x-goog-ext-173412678-bin': 'CgcIAhClARgC',
  'x-goog-ext-174067345-bin': 'CgIIAg==',
}

interface PhotosResponse {
  status: number
  headers: Headers
  bytes: Uint8Array
  text: string
}

export interface GphotoApiOptions {
  authData: string
  timeoutMs?: number
  fetchFn?: typeof fetch
}

export class GphotoApi {
  readonly auth: GphotoAuthData
  readonly language: string
  readonly userAgent: string
  private readonly authData: string
  private readonly timeoutMs: number
  private readonly fetchFn: typeof fetch
  private tokenValue: string | null = null
  private tokenExpiresAt = 0

  constructor(options: GphotoApiOptions) {
    this.authData = options.authData
    this.auth = parseGphotoAuthData(options.authData)
    this.language = this.auth.lang || 'en_US'
    this.timeoutMs = options.timeoutMs ?? 120_000
    this.fetchFn = options.fetchFn ?? fetch
    this.userAgent = `com.google.android.apps.photos/${CLIENT_VERSION_CODE} (Linux; U; Android 9; ${this.language}; Pixel XL; Build/PQ2A.190205.001; Cronet/127.0.6510.5) (gzip)`
  }

  get email(): string {
    return this.auth.email
  }

  async bearer(): Promise<string> {
    const now = Math.floor(Date.now() / 1000)
    if (!this.tokenValue || this.tokenExpiresAt <= now + 30) {
      const token = await getGphotoAccessToken(this.authData, { fetchFn: this.fetchFn })
      this.tokenValue = token.value
      this.tokenExpiresAt = token.expiresAt
    }
    return this.tokenValue
  }

  private async request(
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: BodyInit; timeoutMs?: number } = {},
  ): Promise<PhotosResponse> {
    const response = await this.fetchFn(url, {
      method: init.method ?? 'GET',
      headers: init.headers,
      body: init.body,
      signal: AbortSignal.timeout(init.timeoutMs ?? this.timeoutMs),
    })
    const bytes = new Uint8Array(await response.arrayBuffer())
    return {
      status: response.status,
      headers: response.headers,
      bytes,
      text: new TextDecoder().decode(bytes),
    }
  }

  private async headers(extra: Record<string, string> = {}): Promise<Record<string, string>> {
    return {
      'Accept-Encoding': 'gzip',
      'Accept-Language': this.language,
      'Content-Type': 'application/x-protobuf',
      'User-Agent': this.userAgent,
      Authorization: `Bearer ${await this.bearer()}`,
      ...EXT_HEADERS,
      ...extra,
    }
  }

  private async post(url: string, body: Uint8Array): Promise<Uint8Array> {
    const response = await this.request(url, {
      method: 'POST',
      headers: await this.headers(),
      body: body as BodyInit,
    })
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`gphoto API failed: HTTP ${response.status}`)
    }
    return response.bytes
  }

  async getUploadToken(sha1Base64: string, fileSize: number): Promise<string> {
    const body = new Writer().uint(1, 2).uint(2, 2).uint(3, 1).uint(4, 3).uint(7, fileSize).finish()
    const response = await this.request(UPLOAD_BASE, {
      method: 'POST',
      headers: await this.headers({
        'X-Goog-Hash': `sha1=${sha1Base64}`,
        'X-Upload-Content-Length': String(fileSize),
      }),
      body: body as BodyInit,
    })
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`gphoto upload token failed: HTTP ${response.status}`)
    }
    const uploadId = response.headers.get('x-guploader-uploadid')
    if (!uploadId) throw new Error('gphoto upload token missing upload id')
    return uploadId
  }

  async uploadFile(file: Blob | Uint8Array, uploadToken: string, size: number): Promise<Uint8Array> {
    const headers: Record<string, string> = {
      'Accept-Encoding': 'gzip',
      'Accept-Language': this.language,
      'User-Agent': this.userAgent,
      Authorization: `Bearer ${await this.bearer()}`,
    }
    if (size > 0) headers['Content-Length'] = String(size)
    if (file instanceof Blob && file.type) headers['Content-Type'] = file.type
    const response = await this.request(`${UPLOAD_BASE}?upload_id=${encodeURIComponent(uploadToken)}`, {
      method: 'PUT',
      headers,
      body: file as BodyInit,
      timeoutMs: Math.max(this.timeoutMs, 600_000),
    })
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`gphoto upload failed: HTTP ${response.status}`)
    }
    return response.bytes
  }

  async findRemoteMediaByHash(sha1: Uint8Array): Promise<string | null> {
    const hashMessage = new Writer().bytes(1, sha1).finish()
    const inner = new Writer().message(1, hashMessage).message(2, new Uint8Array(0)).finish()
    const body = new Writer().message(1, inner).finish()
    const raw = await this.post(RPC.findByHash, body)
    return decodeHashLookupMediaKey(raw)
  }

  async commitUpload(params: {
    uploadResponse: Uint8Array
    fileName: string
    sha1: Uint8Array
    uploadTimestamp: number
  }): Promise<string> {
    const inner = new Writer()
      .message(1, params.uploadResponse)
      .string(2, params.fileName)
      .bytes(3, params.sha1)
      .message(4, new Writer().uint(1, params.uploadTimestamp).uint(2, 46000000).finish())
      .uint(7, 3)
      .uint(10, 1)
      .finish()
    const device = new Writer()
      .string(3, MODEL)
      .string(4, MAKE)
      .uint(5, ANDROID_API_VERSION)
      .finish()
    const body = new Writer().message(1, inner).message(2, device).bytes(3, Uint8Array.from([1, 3])).finish()
    return decodeCommitMediaKey(await this.post(RPC.commitUpload, body))
  }
}

export function decodeCommitMediaKey(raw: Uint8Array): string {
  const root = decodeFields(raw)
  const level1 = getBytes(root, 1)
  if (!level1) throw new Error('gphoto commit upload failed: empty response')
  const level3 = getBytes(decodeFields(level1), 3)
  if (!level3) throw new Error('gphoto commit upload rejected')
  const mediaKey = getString(decodeFields(level3), 1)
  if (!mediaKey) throw new Error('gphoto commit upload missing media key')
  return mediaKey
}

export function decodeHashLookupMediaKey(raw: Uint8Array): string | null {
  const root = decodeFields(raw)
  const outer = getBytes(root, 1)
  if (!outer) return null
  const level2 = getBytes(decodeFields(outer), 2)
  if (!level2) return null
  const level3 = getBytes(decodeFields(level2), 2)
  if (!level3) return null
  const key = getString(decodeFields(level3), 1)
  return key || null
}
