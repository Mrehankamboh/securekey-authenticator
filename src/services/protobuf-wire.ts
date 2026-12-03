export class ProtoError extends Error {
  constructor() {
    super('This migration code is damaged.')
    this.name = 'ProtoError'
  }
}

export interface ProtoField {
  number: number
  wire: 0 | 1 | 2 | 5
  varint?: bigint
  bytes?: Uint8Array
}

const MAX_VARINT_BYTES = 10
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

export function readProtoFields(data: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = []
  let offset = 0
  while (offset < data.length) {
    const tag = readVarint(data, offset)
    offset = tag.next
    const number = Number(tag.value >> 3n)
    const wire = Number(tag.value & 7n)
    if (!Number.isInteger(number) || number < 1) throw new ProtoError()

    if (wire === 0) {
      const value = readVarint(data, offset)
      offset = value.next
      fields.push({ number, wire: 0, varint: value.value })
      continue
    }
    if (wire === 1) {
      if (offset + 8 > data.length) throw new ProtoError()
      offset += 8
      fields.push({ number, wire: 1 })
      continue
    }
    if (wire === 5) {
      if (offset + 4 > data.length) throw new ProtoError()
      offset += 4
      fields.push({ number, wire: 5 })
      continue
    }
    if (wire !== 2) throw new ProtoError()

    const length = readVarint(data, offset)
    offset = length.next
    const size = safeInt(length.value)
    if (size < 0 || offset + size > data.length) throw new ProtoError()
    fields.push({ number, wire: 2, bytes: data.subarray(offset, offset + size) })
    offset += size
  }
  return fields
}

export function varintToNumber(value: bigint | undefined): number {
  if (value === undefined) return 0
  return safeInt(value)
}

function readVarint(data: Uint8Array, start: number): { value: bigint; next: number } {
  let value = 0n
  let shift = 0n
  let offset = start
  for (let count = 0; count < MAX_VARINT_BYTES; count += 1) {
    if (offset >= data.length) throw new ProtoError()
    const byte = data[offset]
    offset += 1
    value |= BigInt(byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value, next: offset }
    shift += 7n
  }
  throw new ProtoError()
}

function safeInt(value: bigint): number {
  if (value < 0n || value > MAX_SAFE) throw new ProtoError()
  return Number(value)
}
