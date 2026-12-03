import { createServer } from 'vite'
import { base32 } from '@otplib/plugin-base32-scure'

const failures = []

function check(name, condition) {
  if (condition) {
    console.log(`ok   ${name}`)
    return
  }
  failures.push(name)
  console.error(`FAIL ${name}`)
}

function varint(value) {
  const bytes = []
  let rest = BigInt(value)
  while (rest > 127n) {
    bytes.push(Number((rest & 127n) | 128n))
    rest >>= 7n
  }
  bytes.push(Number(rest))
  return bytes
}

function field(number, wire, body) {
  return [...varint((number << 3) | wire), ...body]
}

function bytesField(number, data) {
  return field(number, 2, [...varint(data.length), ...data])
}

function textField(number, value) {
  return bytesField(number, [...new TextEncoder().encode(value)])
}

function numberField(number, value) {
  return field(number, 0, varint(value))
}

function otpRecord(options) {
  const parts = []
  if (options.secret) parts.push(...bytesField(1, options.secret))
  if (options.name) parts.push(...textField(2, options.name))
  if (options.issuer) parts.push(...textField(3, options.issuer))
  if (options.algorithm) parts.push(...numberField(4, options.algorithm))
  if (options.digits) parts.push(...numberField(5, options.digits))
  if (options.type) parts.push(...numberField(6, options.type))
  return parts
}

function migrationBytes(records, meta = {}) {
  const parts = []
  for (const record of records) {
    const body = otpRecord(record)
    parts.push(...bytesField(1, body))
  }
  if (meta.version) parts.push(...numberField(2, meta.version))
  if (meta.batchSize) parts.push(...numberField(3, meta.batchSize))
  if (meta.batchIndex) parts.push(...numberField(4, meta.batchIndex))
  if (meta.batchId) parts.push(...numberField(5, meta.batchId))
  return Uint8Array.from(parts)
}

function uriFor(bytes) {
  return `otpauth-migration://offline?data=${encodeURIComponent(Buffer.from(bytes).toString('base64'))}`
}

const secretA = Uint8Array.from({ length: 16 }, (_, index) => index + 1)
const secretB = Uint8Array.from({ length: 20 }, (_, index) => 255 - index)
const secretC = Uint8Array.from({ length: 10 }, () => 1)
const shortSecret = Uint8Array.from([1, 2, 3, 4])
const encodedA = base32.encode(secretA, { padding: false })
const encodedB = base32.encode(secretB, { padding: false })
const encodedC = base32.encode(secretC, { padding: false })

const handBuilt = Uint8Array.from([
  0x0a, 0x17,
  0x0a, 0x0a, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01,
  0x12, 0x03, 0x41, 0x64, 0x61,
  0x1a, 0x02, 0x45, 0x78,
  0x30, 0x02,
])

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const migration = await server.ssrLoadModule('/src/services/google-migration.ts')
  const qr = await server.ssrLoadModule('/src/services/qr.service.ts')

  const hand = migration.parseMigrationPayload(handBuilt)
  check('hand-built payload has one account', hand.accounts.length === 1)
  check('hand-built account is ready', hand.accounts[0].status === 'ready')
  check('hand-built name is Ada', hand.accounts[0].accountName === 'Ada')
  check('hand-built issuer is Ex', hand.accounts[0].issuer === 'Ex')
  check('hand-built username is empty', hand.accounts[0].username === '')
  check('hand-built period is 30 seconds', hand.accounts[0].period === 30)
  check('hand-built algorithm defaults to SHA1', hand.accounts[0].algorithm === 'SHA1')
  check('hand-built digits default to 6', hand.accounts[0].digits === 6)
  check('hand-built secret matches an independent Base32 encoder', hand.accounts[0].secret === encodedC)
  check('hand-built secret is absent from the batch metadata', !JSON.stringify(hand.batch).includes(encodedC))

  const multi = migration.parseMigrationUri(uriFor(migrationBytes([
    { secret: secretA, name: 'Ada', issuer: 'Example', algorithm: 1, digits: 1, type: 2 },
    { secret: secretB, name: 'Work', issuer: 'Other', algorithm: 2, digits: 2, type: 2 },
    { secret: secretA, name: 'Ops', issuer: 'Third', algorithm: 3, digits: 1, type: 2 },
  ], { version: 1, batchSize: 2, batchIndex: 1, batchId: 99 })))
  check('multiple accounts stay in one payload', multi.accounts.length === 3)
  check('first account name and issuer are preserved', multi.accounts[0].accountName === 'Ada' && multi.accounts[0].issuer === 'Example')
  check('SHA1 secret matches the independent encoder', multi.accounts[0].secret === encodedA && multi.accounts[0].algorithm === 'SHA1')
  check('SHA256 and eight digits are mapped', multi.accounts[1].algorithm === 'SHA256' && multi.accounts[1].digits === 8 && multi.accounts[1].secret === encodedB)
  check('SHA512 is mapped', multi.accounts[2].algorithm === 'SHA512' && multi.accounts[2].digits === 6)
  check('every ready account uses a 30 second period', multi.accounts.every((account) => account.period === 30))
  check('batch metadata is returned', multi.batch.version === 1 && multi.batch.batchSize === 2 && multi.batch.batchIndex === 1 && multi.batch.batchId === 99 && multi.batch.metadataMissing === false)

  const labeled = migration.parseMigrationPayload(migrationBytes([
    { secret: secretA, name: 'Example:Ada', type: 2 },
  ]))
  check('a combined label keeps both issuer and account name', labeled.accounts[0].issuer === 'Example' && labeled.accounts[0].accountName === 'Ada')
  check('missing batch metadata is reported and the account remains', labeled.batch.metadataMissing === true && labeled.batch.batchSize === 0 && labeled.accounts[0].status === 'ready')

  const hotp = migration.parseMigrationPayload(migrationBytes([
    { secret: secretA, name: 'Counter', issuer: 'Example', type: 1 },
  ]))
  check('HOTP is unsupported and still returned', hotp.accounts.length === 1 && hotp.accounts[0].status === 'unsupported')
  check('HOTP reason does not include the secret', hotp.accounts[0].reason === 'HOTP accounts cannot be imported.' && !JSON.stringify(hotp.accounts[0]).includes(encodedA))

  const badSecret = migration.parseMigrationPayload(migrationBytes([
    { secret: shortSecret, name: 'Short', issuer: 'Example', type: 2 },
  ]))
  check('a short secret is invalid and still returned', badSecret.accounts[0].status === 'invalid')
  check('an invalid secret is not returned', !('secret' in badSecret.accounts[0]))

  const badAlgorithm = migration.parseMigrationPayload(migrationBytes([
    { secret: secretA, name: 'Ada', issuer: 'Example', algorithm: 4, type: 2 },
  ]))
  check('an unsupported algorithm is identified', badAlgorithm.accounts[0].status === 'unsupported' && badAlgorithm.accounts[0].reason.includes('algorithm'))

  let damaged = ''
  try {
    migration.parseMigrationPayload(Uint8Array.from([0x0a, 0x10]))
  } catch (error) {
    damaged = error instanceof Error ? error.message : ''
  }
  check('corrupted protobuf data is rejected', damaged === 'This migration code is damaged.')

  let invalidUri = ''
  try {
    migration.parseMigrationUri('https://example.com/not-an-export')
  } catch (error) {
    invalidUri = error instanceof Error ? error.message : ''
  }
  check('an invalid migration URI is rejected', invalidUri === 'This is not a Google Authenticator export code.')

  let missingData = ''
  try {
    migration.parseMigrationUri('otpauth-migration://offline')
  } catch (error) {
    missingData = error instanceof Error ? error.message : ''
  }
  check('a migration URI without data is rejected', missingData === 'This export code is missing its data.')

  const standard = 'otpauth://totp/Example:Ada?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example'
  const parsedStandard = qr.qrService.parseOtpAuthUri(standard)
  check('the standard QR parser still reads one otpauth account', parsedStandard.accountName === 'Ada' && parsedStandard.issuer === 'Example')
  let rejected = ''
  try {
    qr.qrService.parseOtpAuthUri(uriFor(handBuilt))
  } catch (error) {
    rejected = error instanceof Error ? error.message : ''
  }
  check('the standard parser does not accept a migration code', rejected === 'This is not an authenticator QR code.' && !rejected.includes(encodedC))

  const base64 = Buffer.from(handBuilt).toString('base64')
  const rawPlus = `otpauth-migration://offline?data=${base64}`
  const urlSafe = `otpauth-migration://offline?data=${base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')}`
  check('a standard data parameter decodes', migration.parseMigrationUri(rawPlus).accounts[0].accountName === 'Ada')
  check('a URL-safe data parameter decodes', migration.parseMigrationUri(urlSafe).accounts[0].secret === encodedC)

  const ready = multi.accounts
  const classified = migration.classifyMigrationAccounts(ready, [{ issuer: 'Example', secret: encodedA }])
  check('the same issuer and secret is a duplicate', classified[0].kind === 'duplicate' && !JSON.stringify(classified[0]).includes(encodedA))
  check('a different issuer with the same secret is kept with a warning', classified[2].kind === 'potential-duplicate' && classified[2].warning === migration.POTENTIAL_DUPLICATE_WARNING && !classified[2].warning.includes(encodedA))
  check('a distinct account is importable', classified[1].kind === 'import')

  const within = migration.classifyMigrationAccounts([ready[0], ready[0]], [])
  check('a repeated account in one payload is a duplicate', within[0].kind === 'import' && within[1].kind === 'duplicate')
} finally {
  await server.close()
}

if (failures.length > 0) {
  console.error(`${failures.length} phase 8 check(s) failed`)
  process.exit(1)
}
console.log('phase 8 migration checks passed')
