import { readFileSync } from 'node:fs'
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
  if (options.type !== undefined) parts.push(...numberField(6, options.type))
  else parts.push(...numberField(6, 2))
  return parts
}

function migrationBytes(records, meta) {
  const parts = []
  for (const record of records) parts.push(...bytesField(1, otpRecord(record)))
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
  const preview = await server.ssrLoadModule('/src/services/import-preview.ts')
  const sessions = await server.ssrLoadModule('/src/services/authenticator-import-session.ts')
  const migration = await server.ssrLoadModule('/src/services/google-migration.ts')
  const qr = await server.ssrLoadModule('/src/services/qr.service.ts')

  check('progress shows received and expected', preview.formatQrProgress(2, 3) === 'Received: 2 / 3 QR codes.')
  check('progress waits before the batch size is known', preview.formatQrProgress(0, 0) === 'Received: 0 QR codes.')
  check('missing pieces use QR positions', preview.formatMissingQr([0, 2]) === 'Missing QR codes: 1, 3.')
  check('an empty missing list stays blank', preview.formatMissingQr([]) === '')
  check('collecting status is labeled', preview.sessionStatusLabel('collecting') === 'Collecting QR codes')

  const encodedA = migration.encodeBase32(secretA)
  const parsed = qr.qrService.parseOtpAuthUri(`otpauth://totp/Example:Ada?secret=${encodedA}&issuer=Example`)
  const otpRows = preview.previewFromOtp(parsed)
  check('a standard QR becomes one selectable account', otpRows.length === 1 && otpRows[0].accountName === 'Ada' && otpRows[0].issuer === 'Example' && otpRows[0].selectable)
  check('a standard QR preview hides the secret', !JSON.stringify(otpRows).includes(encodedA))

  const batch = sessions.createAuthenticatorImportSession()
  batch.add(code('Ben', secretB, { version: 1, batchSize: 3, batchIndex: 1, batchId: 21 }))
  batch.add(code('Ada', secretA, { version: 1, batchSize: 3, batchId: 21 }))
  const finished = batch.add(uriFor(migrationBytes([
    { secret: secretC, name: 'Cara', issuer: 'Example' },
    { secret: secretB, name: 'Ben again', issuer: 'Other' },
    { secret: secretA, name: 'Counter', issuer: 'Example', type: 1 },
  ], { version: 1, batchSize: 3, batchIndex: 2, batchId: 21 })))
  const rows = preview.previewFromMigration(finished.accounts, [{ issuer: 'Example', secret: encodedA }])
  check('every account from every piece is previewed once', rows.map((item) => item.accountName).join(',') === 'Ada,Ben,Cara,Ben again,Counter')
  check('an existing account is marked duplicate', rows[0].status === 'duplicate' && rows[0].selectable === false)
  check('a new account stays valid', rows[1].status === 'valid' && rows[1].issuer === 'Example')
  check('the same secret under another issuer is a warning', rows[3].status === 'warning' && rows[3].detail.length > 0)
  check('an unsupported account stays visible', rows[4].status === 'unsupported' && rows[4].selectable === false)
  check('preview rows do not contain secrets', !JSON.stringify(rows).includes(encodedA) && !JSON.stringify(rows).includes(migration.encodeBase32(secretB)) && !JSON.stringify(rows).includes(migration.encodeBase32(secretC)))

  const selected = preview.defaultSelectedIds(rows)
  check(
    'valid accounts start selected and duplicates do not',
    selected.length === 2 && selected.includes(rows[1].id) && selected.includes(rows[2].id) && !selected.includes(rows[0].id) && !selected.includes(rows[3].id),
  )
  const all = preview.selectAllValid(rows)
  check('select all includes importable accounts only', all.includes(rows[1].id) && all.includes(rows[2].id) && all.includes(rows[3].id) && !all.includes(rows[0].id) && !all.includes(rows[4].id))
  const toggled = preview.toggleRow(rows, all, rows[1].id)
  check('an individual account can be deselected', !toggled.includes(rows[1].id) && toggled.includes(rows[2].id) && toggled.includes(rows[3].id))
  const skipped = preview.skipDuplicateSelection(rows, all)
  check('skip duplicates removes warnings', !skipped.includes(rows[3].id) && skipped.includes(rows[1].id) && skipped.includes(rows[2].id))
  check('a duplicate row cannot be selected', preview.toggleRow(rows, [], rows[0].id).length === 0)
  const cleared = preview.buildImportResult(rows, [])
  check('deselect all leaves nothing selected', cleared.selected === 0 && cleared.imported === 0 && cleared.failed === 0)

  const result = preview.buildImportResult(rows, skipped, { imported: 2, failed: 0 })
  check(
    'the review counts the batch without saving',
    result.detected === 5 && result.valid === 2 && result.selected === 2 && result.duplicates === 1 && result.warnings === 1 && result.unsupported === 1 && result.invalid === 0 && result.imported === 2 && result.failed === 0,
  )
  check('the review result does not contain a secret', !JSON.stringify(result).includes(encodedA))

  const prepared = preview.prepareMigrationPreview(finished.accounts, [{ issuer: 'Example', secret: encodedA }])
  const recordsApi = await server.ssrLoadModule('/src/services/account-records.ts')
  const organize = await server.ssrLoadModule('/src/services/account-organize.ts')
  check('only importable accounts keep a private draft', prepared.drafts.map((draft) => draft.accountName).join(',') === 'Ben,Cara,Ben again')
  check('preview rows still hide secrets after drafts are prepared', !JSON.stringify(prepared.rows).includes(migration.encodeBase32(secretB)))
  const heldSecret = prepared.drafts[0].secret
  batch.clear()
  check('clearing the parsed batch keeps the draft copy', heldSecret.length > 0 && prepared.drafts[0].secret === heldSecret)
  const chosen = preview.takeSelectedDrafts(prepared.drafts, [prepared.rows[1].id, prepared.rows[2].id])
  check('only selected drafts are handed to the save step', chosen.map((draft) => draft.accountName).join(',') === 'Ben,Cara')
  const records = preview.accountRecordsFromDrafts(chosen, ['id-ben', 'id-cara'], 10, -2)
  check('selected drafts become vault records in export order', records.every((account) => recordsApi.isAccountRecord(account)) && records[0].accountName === 'Ben' && records[0].position === -2 && records[1].position === -1)
  const merged = organize.mergeAccounts([records[0]], preview.accountRecordsFromDrafts([chosen[0]], ['id-other'], 11, -3))
  check('an account that is already saved is not added again', merged.duplicates === 1 && merged.accounts.length === 1)
  const existing = preview.accountRecordsFromDrafts([chosen[0]], ['saved-ben'], 1, 0)
  const planned = preview.planVaultImport(
    [
      { ...chosen[0], id: 'again' },
      { ...chosen[1], id: 'new-cara' },
      { ...chosen[1], id: 'bad', secret: 'not-base32' },
    ],
    existing,
    ['plan-1', 'plan-2', 'plan-3'],
    20,
  )
  check(
    'the vault plan keeps existing accounts and counts skips',
    planned.imported === 1 &&
      planned.skippedDuplicates === 1 &&
      planned.failed === 1 &&
      planned.accounts.length === 2 &&
      planned.accounts.some((account) => account.id === 'saved-ben') &&
      planned.accounts.some((account) => account.accountName === 'Cara') &&
      !JSON.stringify({ imported: planned.imported, failed: planned.failed, skippedDuplicates: planned.skippedDuplicates }).includes(chosen[0].secret),
  )
  const lockedResult = preview.buildImportResult(rows, skipped, { imported: 0, failed: 0, skippedDuplicates: 0, needsUnlock: true })
  check('a locked save is not reported as imported', lockedResult.imported === 0 && lockedResult.failed === 0)
  const refreshed = preview.refreshSelectableRows(prepared.rows, prepared.drafts, [{ issuer: 'Example', secret: prepared.drafts[0].secret }])
  check(
    'a later vault check marks a saved draft as a duplicate',
    refreshed.find((row) => row.accountName === 'Ben')?.status === 'duplicate' &&
      refreshed.find((row) => row.accountName === 'Cara')?.status === 'valid' &&
      refreshed.filter((row) => row.status === 'unsupported').length === prepared.rows.filter((row) => row.status === 'unsupported').length,
  )
  preview.wipeDraftSecrets(prepared.drafts)
  preview.wipeDraftSecrets(chosen)
  check('draft secrets are cleared after the save handoff', prepared.drafts.every((draft) => draft.secret === '') && chosen.every((draft) => draft.secret === '') && !JSON.stringify(result).includes(heldSecret))

  check('clearing the session removes a previewed secret', finished.accounts[1].secret === '')

  const importSource = readFileSync(new URL('../src/components/ImportAccounts.tsx', import.meta.url), 'utf8')
  // The page title sits in the shared window toolbar; the methods are on the import page itself.
  const toolbarSource = readFileSync(new URL('../src/components/DashboardHome.tsx', import.meta.url), 'utf8')
  check(
    'the import page names the supported methods',
    toolbarSource.includes("import: 'Import Accounts'") &&
      ['Google Authenticator', 'Standard TOTP QR', 'Upload QR Image', 'Manual Import'].every((label) => importSource.includes(label)),
  )
  check('the import page explains the phone export and that it is not deleted', importSource.includes('Transfer accounts') && importSource.includes('will not be deleted'))
  check('the import page states that secrets stay hidden until confirm', importSource.includes('Secret keys are not shown.') && importSource.includes('Nothing is saved until you confirm.'))
  check('unsupported apps are not offered as methods', !importSource.includes('Authy') && !importSource.includes('Microsoft Authenticator'))
  check('confirmation is explicit and the page does not write the vault itself', importSource.includes('Import Selected Accounts') && importSource.includes('onImport') && !importSource.includes('vault.service') && !importSource.includes('chrome.storage'))
  const previewSource = readFileSync(new URL('../src/services/import-preview.ts', import.meta.url), 'utf8')
  check('import UI does not save or store accounts', !importSource.includes('vault.service') && !importSource.includes('storage.service') && !importSource.includes('chrome.storage') && !previewSource.includes('chrome.storage'))
  check('dashboard navigation includes Import Accounts', readFileSync(new URL('../src/components/DashboardHome.tsx', import.meta.url), 'utf8').includes('Import Accounts'))
  const appSource = readFileSync(new URL('../src/components/AuthenticatorApp.tsx', import.meta.url), 'utf8')
  check('popup can open the import page', appSource.includes("openDashboard('import')"))
  check('selected imports go through the existing vault save', appSource.includes('planVaultImport') && appSource.includes('commit(plan.accounts)') && appSource.includes('needsUnlock'))
  check('a locked vault is unlocked before the save continues', importSource.includes("setStage('unlock')") && importSource.includes('Save in vault') && importSource.includes('Back to Dashboard') && importSource.includes('could not be saved') && importSource.includes("setStage('preview')"))
} finally {
  await server.close()
}

if (failures.length > 0) {
  console.error(`${failures.length} phase 10 check(s) failed`)
  process.exit(1)
}
console.log('phase 10 import screen checks passed')
