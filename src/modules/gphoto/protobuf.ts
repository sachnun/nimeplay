export type Wire = 0 | 1 | 2 | 5

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export class Writer {
  private chunks: Uint8Array[] = []
  private pending: number[] = []

  private drain(): void {
    if (this.pending.length > 0) {
      this.chunks.push(Uint8Array.from(this.pending))
      this.pending = []
    }
  }

  private varint(value: number | bigint): void {
    let current = typeof value === 'bigint' ? value : BigInt(Math.trunc(value))
    if (current < 0n) current += 1n << 64n
    do {
      let byte = Number(current & 0x7fn)
      current >>= 7n
      if (current > 0n) byte |= 0x80
      this.pending.push(byte)
    } while (current > 0n)
  }

  private tag(field: number, wire: Wire): void {
    this.varint((field << 3) | wire)
  }

  uint(field: number, value: number | bigint): this {
    this.tag(field, 0)
    this.varint(value)
    return this
  }

  bytes(field: number, value: Uint8Array): this {
    this.tag(field, 2)
    this.varint(value.length)
    this.drain()
    this.chunks.push(value)
    return this
  }

  string(field: number, value: string): this {
    return this.bytes(field, encoder.encode(value))
  }

  message(field: number, value: Uint8Array): this {
    return this.bytes(field, value)
  }

  finish(): Uint8Array {
    this.drain()
    const total = this.chunks.reduce((sum, chunk) => sum + chunk.length, 0)
    const out = new Uint8Array(total)
    let offset = 0
    for (const chunk of this.chunks) {
      out.set(chunk, offset)
      offset += chunk.length
    }
    return out
  }
}

export interface Field {
  field: number
  wire: Wire
  value: Uint8Array | bigint
}

export function decodeFields(buf: Uint8Array): Field[] {
  const fields: Field[] = []
  let pos = 0
  const readVarint = (): bigint => {
    let shift = 0n
    let out = 0n
    for (;;) {
      if (pos >= buf.length) throw new Error('protobuf: truncated varint')
      const byte = buf[pos++] ?? 0
      out |= BigInt(byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return out
      shift += 7n
    }
  }
  while (pos < buf.length) {
    const tag = Number(readVarint())
    const field = tag >>> 3
    const wire = (tag & 7) as Wire
    if (wire === 0) {
      fields.push({ field, wire, value: readVarint() })
    } else if (wire === 1) {
      fields.push({ field, wire, value: buf.subarray(pos, pos + 8) })
      pos += 8
    } else if (wire === 2) {
      const length = Number(readVarint())
      fields.push({ field, wire, value: buf.subarray(pos, pos + length) })
      pos += length
    } else if (wire === 5) {
      fields.push({ field, wire, value: buf.subarray(pos, pos + 4) })
      pos += 4
    } else {
      throw new Error(`protobuf: unsupported wire type ${wire}`)
    }
  }
  return fields
}

export function getBytes(fields: Field[], field: number): Uint8Array | undefined {
  const match = fields.find(entry => entry.field === field && entry.wire === 2)
  return match && match.value instanceof Uint8Array ? match.value : undefined
}

export function getNumber(fields: Field[], field: number, fallback = 0): number {
  const match = fields.find(entry => entry.field === field && entry.wire === 0)
  return match && typeof match.value === 'bigint' ? Number(match.value) : fallback
}

export function getString(fields: Field[], field: number, fallback = ''): string {
  const bytes = getBytes(fields, field)
  return bytes ? decoder.decode(bytes) : fallback
}
