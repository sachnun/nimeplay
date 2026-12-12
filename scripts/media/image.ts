import sharp from 'sharp'

const WEBP_QUALITY = 78

interface OptimizedImage {
  bytes: ArrayBuffer
  contentType: string
}

function toArrayBuffer(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

export async function optimizeImage(bytes: ArrayBuffer, contentType: string, maxSize: number): Promise<OptimizedImage> {
  try {
    const input = Buffer.from(bytes)
    const { width, format } = await sharp(input).metadata()
    if (!format || format === 'gif') return { bytes, contentType }
    let pipeline = sharp(input)
    if (width && width > maxSize) pipeline = pipeline.resize({ width: maxSize, withoutEnlargement: true })
    const output = await pipeline.webp({ quality: WEBP_QUALITY }).toBuffer()
    if (output.byteLength === 0 || output.byteLength >= input.byteLength) return { bytes, contentType }
    return { bytes: toArrayBuffer(output), contentType: 'image/webp' }
  } catch {
    return { bytes, contentType }
  }
}
