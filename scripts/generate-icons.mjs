import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')

const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c
}

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBuffer = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
  return Buffer.concat([length, typeBuffer, data, crc])
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    const start = y * (size * 4 + 1)
    raw[start] = 0
    pixels.copy(raw, start + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function mix(a, b, t) {
  return a + (b - a) * t
}

function inRoundRect(x, y, size, radius) {
  const inner = Math.min(Math.max(x, radius), size - radius)
  const innerY = Math.min(Math.max(y, radius), size - radius)
  const dx = x - inner
  const dy = y - innerY
  return dx * dx + dy * dy <= radius * radius
}

function render(size) {
  const scale = 4
  const big = size * scale
  const source = Buffer.alloc(big * big * 4)
  const radius = big * 0.22

  for (let y = 0; y < big; y += 1) {
    for (let x = 0; x < big; x += 1) {
      const i = (y * big + x) * 4
      if (!inRoundRect(x + 0.5, y + 0.5, big, radius)) continue
      const t = y / big
      source[i] = mix(20, 10, t)
      source[i + 1] = mix(26, 14, t)
      source[i + 2] = mix(36, 20, t)
      source[i + 3] = 255
    }
  }

  const cx = big * 0.38
  const cy = big * 0.5
  const head = big * 0.155
  const hole = big * 0.062
  const shaftTop = cy - big * 0.045
  const shaftBottom = cy + big * 0.045
  const shaftLeft = cx + head * 0.55
  const shaftRight = big * 0.8

  function paintKey(x, y) {
    const dx = x - cx
    const dy = y - cy
    const inHead = dx * dx + dy * dy <= head * head
    const inHole = dx * dx + dy * dy <= hole * hole
    const inShaft = x >= shaftLeft && x <= shaftRight && y >= shaftTop && y <= shaftBottom
    const toothWidth = big * 0.05
    const toothTop = shaftBottom
    const toothBottom = shaftBottom + big * 0.11
    const inTooth =
      y >= toothTop &&
      y <= toothBottom &&
      ((x >= shaftRight - toothWidth * 3.2 && x <= shaftRight - toothWidth * 2.2) ||
        (x >= shaftRight - toothWidth * 1.5 && x <= shaftRight - toothWidth * 0.5))
    if ((inHead && !inHole) || inShaft || inTooth) return [62, 224, 168, 255]
    return null
  }

  for (let y = 0; y < big; y += 1) {
    for (let x = 0; x < big; x += 1) {
      const color = paintKey(x + 0.5, y + 0.5)
      if (!color) continue
      const i = (y * big + x) * 4
      if (source[i + 3] === 0) continue
      source[i] = color[0]
      source[i + 1] = color[1]
      source[i + 2] = color[2]
      source[i + 3] = color[3]
    }
  }

  const pixels = Buffer.alloc(size * size * 4)
  const samples = scale * scale
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let oy = 0; oy < scale; oy += 1) {
        for (let ox = 0; ox < scale; ox += 1) {
          const i = ((y * scale + oy) * big + (x * scale + ox)) * 4
          r += source[i]
          g += source[i + 1]
          b += source[i + 2]
          a += source[i + 3]
        }
      }
      const o = (y * size + x) * 4
      pixels[o] = Math.round(r / samples)
      pixels[o + 1] = Math.round(g / samples)
      pixels[o + 2] = Math.round(b / samples)
      pixels[o + 3] = Math.round(a / samples)
    }
  }
  return pixels
}

mkdirSync(outDir, { recursive: true })
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(outDir, `icon${size}.png`), png(size, render(size)))
}
