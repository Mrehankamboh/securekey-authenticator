import { createServer } from 'vite'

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
  const parts = [...bytesField(1, options.secret), ...textField(2, options.name)]
  if (options.issuer) parts.push(...textField(3, options.issuer))
  parts.push(...numberField(6, options.type ?? 2))
  return parts
}

function migrationBytes(records, meta) {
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

const secretA = Uint8Array.from({ length: 16 }, (_, index) => index + 3)
const secretB = Uint8Array.from({ length: 16 }, (_, index) => index + 30)
const secretC = Uint8Array.from({ length: 16 }, (_, index) => index + 50)

function code(name, secret, meta) {
  return uriFor(migrationBytes([{ secret, name, issuer: 'Example' }], meta))
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const sessions = await server.ssrLoadModule('/src/services/authenticator-import-session.ts')
  const migration = await server.ssrLoadModule('/src/services/google-migration.ts')

  const single = sessions.createAuthenticatorImportSession()
  const one = single.add(code('Ada', secretA, { version: 1, batchSize: 1, batchId: 11 }))
  check('a single QR export completes', one.status === 'complete' && one.receivedCount === 1 && one.expectedCount === 1)
  check('a single QR export has no missing piece', one.missingIndexes.length === 0 && one.accounts.length === 1 && one.accounts[0].accountName === 'Ada')
  check('a finished single export clears the raw pieces', one.payloadsCleared === true)

  const many = sessions.createAuthenticatorImportSession()
  const first = many.add(code('Ben', secretB, { version: 1, batchSize: 3, batchIndex: 1, batchId: 21 }))
  check('the first of three codes starts the session', first.status === 'collecting' && first.receivedCount === 1 && first.expectedCount === 3)
  check('missing pieces are listed', first.missingIndexes.join(',') === '0,2')
  const second = many.add(code('Ada', secretA, { version: 1, batchSize: 3, batchId: 21 }))
  check('codes can arrive out of order', second.status === 'collecting' && second.receivedIndexes.join(',') === '0,1' && second.missingIndexes.join(',') === '2')
  const third = many.add(uriFor(migrationBytes([
    { secret: secretC, name: 'Cara', issuer: 'Example' },
    { secret: secretB, name: 'Ben again', issuer: 'Other' },
  ], { version: 1, batchSize: 3, batchIndex: 2, batchId: 21 })))
  check('all pieces complete the export', third.status === 'complete' && third.receivedCount === 3 && third.missingIndexes.length === 0)
  check('accounts from every piece are kept in index order', third.accounts.map((account) => account.accountName).join(',') === 'Ada,Ben,Cara,Ben again')
  check('combined accounts are not doubled', third.accounts.length === 4)
  check('raw pieces are cleared when the export is complete', third.payloadsCleared === true)
  const held = third.accounts[0]
  many.clear()
  check('clearing a finished session removes the secret', held.secret === '' && many.snapshot().status === 'idle' && many.snapshot().accounts.length === 0)

  const duplicate = sessions.createAuthenticatorImportSession()
  duplicate.add(code('Ada', secretA, { version: 1, batchSize: 2, batchId: 31 }))
  const again = duplicate.add(code('Ada', secretA, { version: 1, batchSize: 2, batchId: 31 }))
  check('a repeated QR piece is rejected', again.error === 'This QR code was already added.' && again.receivedCount === 1 && again.status === 'collecting')

  const other = duplicate.add(code('Other', secretB, { version: 1, batchSize: 2, batchIndex: 1, batchId: 99 }))
  check('a different batch is rejected', other.error === 'This QR code is from a different export.' && other.receivedCount === 1 && other.batchId === 31)

  const badIndex = sessions.createAuthenticatorImportSession()
  const indexed = badIndex.add(code('Ada', secretA, { version: 1, batchSize: 2, batchIndex: 4, batchId: 41 }))
  check('an invalid batch position is rejected', indexed.error === 'This QR code has an invalid position in the export.' && indexed.status === 'idle')

  const badSize = sessions.createAuthenticatorImportSession()
  const sized = badSize.add(code('Ada', secretA, { version: 1, batchId: 41 }))
  check('missing batch metadata is rejected', sized.error === 'This export does not say how many QR codes it contains.' && sized.status === 'idle')

  const broken = sessions.createAuthenticatorImportSession()
  broken.add(code('Ada', secretA, { version: 1, batchSize: 2, batchId: 51 }))
  const damaged = broken.add('otpauth-migration://offline?data=****')
  check('a damaged code does not remove pieces already collected', damaged.error === 'This migration code is damaged.' && damaged.receivedCount === 1 && damaged.status === 'collecting')

  const open = sessions.createAuthenticatorImportSession()
  open.add(code('Ada', secretA, { version: 1, batchSize: 2, batchId: 61 }))
  const cancelled = open.cancel()
  check('cancel clears the session', cancelled.status === 'cancelled' && cancelled.receivedCount === 0 && cancelled.accounts.length === 0 && cancelled.payloadsCleared === true)
  const blocked = open.add(code('Ben', secretB, { version: 1, batchSize: 1, batchId: 62 }))
  check('a cancelled session does not accept another code', blocked.error === 'Start a new import before scanning another code.')
  const restarted = open.restart()
  const next = open.add(code('Ben', secretB, { version: 1, batchSize: 1, batchId: 62 }))
  check('restart allows a new export', restarted.status === 'idle' && next.status === 'complete' && next.accounts[0].accountName === 'Ben')

  const partial = sessions.createAuthenticatorImportSession()
  partial.add(code('Ada', secretA, { version: 1, batchSize: 2, batchId: 71 }))
  check('an incomplete export is not combined yet', partial.snapshot().accounts.length === 0 && partial.snapshot().missingIndexes.join(',') === '1')

  const encoded = migration.encodeBase32(secretA)
  check('session errors do not include a secret', !JSON.stringify(again).includes(encoded) && !again.error.includes(encoded))
} finally {
  await server.close()
}

if (failures.length > 0) {
  console.error(`${failures.length} phase 9 check(s) failed`)
  process.exit(1)
}
console.log('phase 9 import session checks passed')
