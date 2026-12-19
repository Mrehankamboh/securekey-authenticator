import { crc32, deflateRawSync } from 'node:zlib'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function walk(directory, files = []) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) walk(path, files)
    else files.push(path)
  }
  return files
}

function dosDateTime(date) {
  const year = Math.max(date.getFullYear(), 1980)
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { dosTime, dosDate }
}

function zipEntry(name, data, date) {
  const compressed = deflateRawSync(data)
  const useStore = compressed.length >= data.length
  const payload = useStore ? data : compressed
  const method = useStore ? 0 : 8
  const crc = crc32(data)
  const nameBuf = Buffer.from(name, 'utf8')
  const { dosTime, dosDate } = dosDateTime(date)

  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(0, 6)
  local.writeUInt16LE(method, 8)
  local.writeUInt16LE(dosTime, 10)
  local.writeUInt16LE(dosDate, 12)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(payload.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(nameBuf.length, 26)
  local.writeUInt16LE(0, 28)

  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(0, 8)
  central.writeUInt16LE(method, 10)
  central.writeUInt16LE(dosTime, 12)
  central.writeUInt16LE(dosDate, 14)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(payload.length, 20)
  central.writeUInt32LE(data.length, 24)
  central.writeUInt16LE(nameBuf.length, 28)
  central.writeUInt16LE(0, 30)
  central.writeUInt16LE(0, 32)
  central.writeUInt16LE(0, 34)
  central.writeUInt16LE(0, 36)
  central.writeUInt32LE(0, 38)
  central.writeUInt32LE(0, 42)

  return {
    local: Buffer.concat([local, nameBuf, payload]),
    central: Buffer.concat([central, nameBuf]),
  }
}

export function packExtensionZip(distDir = join(root, 'dist')) {
  const manifestPath = join(distDir, 'manifest.json')
  if (!statSync(manifestPath).isFile()) {
    throw new Error('dist/manifest.json is missing. Build the extension before packing it.')
  }

  const files = walk(distDir).sort()
  const locals = []
  const centrals = []
  let offset = 0

  for (const file of files) {
    const name = relative(distDir, file).split('\\').join('/')
    const entry = zipEntry(name, readFileSync(file), statSync(file).mtime)
    entry.central.writeUInt32LE(offset, 42)
    locals.push(entry.local)
    centrals.push(entry.central)
    offset += entry.local.length
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...locals, ...centrals, end])
}

export function writeExtensionZip(outFile = join(root, 'site', 'securekey-extension.zip')) {
  mkdirSync(dirname(outFile), { recursive: true })
  const zip = packExtensionZip()
  writeFileSync(outFile, zip)
  return zip.length
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  const bytes = writeExtensionZip()
  console.log(`Packed dist into site/securekey-extension.zip (${bytes} bytes).`)
}
