import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

/**
 * Older vaults and backups keep opening after the 200-character limits, and a
 * locked vault never shows an add form whose account would be dropped.
 */
const memory = (store) => ({
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
})
globalThis.localStorage = memory(new Map())
globalThis.sessionStorage = memory(new Map())

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })

let failed = 0
function check(name, ok) {
  if (ok) console.log(`ok   ${name}`)
  else {
    failed += 1
    console.error(`FAIL ${name}`)
  }
}

async function errorOf(run) {
  try {
    await run()
    return null
  } catch (error) {
    return error
  }
}

const password = 'Orchard-lamp-31'
const backupPassword = 'Lantern-river-7'
const base = { algorithm: 'SHA1', digits: 6, period: 30, username: '' }
// Saved by a version before the limits: one normal account and one whose
// name, issuer, and username are longer than 200 characters.
const legacy = [
  { ...base, id: '33333333-3333-4333-8333-333333333333', accountName: 'Work', issuer: 'GitHub', secret: 'JBSWY3DPEHPK3PXP' },
  {
    ...base,
    id: '44444444-4444-4444-8444-444444444444',
    accountName: 'n'.repeat(240),
    issuer: 'i'.repeat(250),
    username: 'u'.repeat(300),
    secret: 'KRUGS4ZANFZSAYJAONSWG4TFOQQGWZLZ',
  },
]

try {
  const records = await server.ssrLoadModule('/src/services/account-records.ts')
  const encryption = await server.ssrLoadModule('/src/services/encryption.service.ts')
  const storage = await server.ssrLoadModule('/src/services/storage.service.ts')
  const vault = await server.ssrLoadModule('/src/services/vault.service.ts')
  const backup = await server.ssrLoadModule('/src/services/backup.service.ts')
  const preview = await server.ssrLoadModule('/src/services/import-preview.ts')
  const validation = await server.ssrLoadModule('/src/utils/validation.ts')

  // Reading what older versions saved.
  const payload = new TextEncoder().encode(JSON.stringify({ version: 1, accounts: legacy }))
  await storage.storageService.save(await encryption.encryptionService.encrypt(payload, password))
  const opened = await errorOf(async () => {
    const rows = await vault.vaultService.unlock(password)
    if (rows.length !== 2 || rows[1].accountName.length !== 240) throw new Error('wrong rows')
  })
  check('an older vault with long names still opens', opened === null)
  const file = await backup.backupService.createBackup(legacy, backupPassword)
  const restored = await backup.backupService.openBackup(file, backupPassword).catch(() => [])
  check('an older backup with long names still restores', restored.length === 2)
  check('saved records accept older long fields', records.isSavedAccountRecord(legacy[1]))

  // Saved-record rules still reject a broken shape.
  check('saved records still need a known algorithm', !records.isSavedAccountRecord({ ...legacy[0], algorithm: 'MD5' }))
  check('saved records still need 6, 7, or 8 digits', !records.isSavedAccountRecord({ ...legacy[0], digits: 5 }))
  check('saved records still need a secret', !records.isSavedAccountRecord({ ...legacy[0], secret: undefined }))
  check('saved records still need an id', !records.isSavedAccountRecord({ ...legacy[0], id: '' }))
  const brokenPayload = new TextEncoder().encode(JSON.stringify({ version: 1, accounts: [{ ...legacy[0], period: 45 }] }))
  await storage.storageService.save(await encryption.encryptionService.encrypt(brokenPayload, password))
  const broken = await errorOf(() => vault.vaultService.unlock(password))
  check('a vault with a broken record is still refused', broken instanceof vault.VaultError)

  // New input keeps the limits.
  check('new records reject a name over 200 characters', !records.isAccountRecord(legacy[1]))
  check('new records reject an invalid secret', !records.isAccountRecord({ ...legacy[0], secret: 'not-base32!' }))
  check('new records accept a normal account', records.isAccountRecord(legacy[0]))
  const draft = { id: 'import-0', accountName: 'x'.repeat(201), issuer: 'Example', username: '', secret: 'KRUGS4ZANFZSAYJAONSWG4TFOQQGWZLZ', algorithm: 'SHA1', digits: 6, period: 30 }
  const plan = preview.planVaultImport([draft], [], ['55555555-5555-4555-8555-555555555555'], 1)
  check('imports still refuse a name over 200 characters', plan.imported === 0 && plan.failed === 1)
  const errors = validation.validateAccountForm(
    { accountName: 'x'.repeat(201), issuer: 'Example', username: '', secret: 'KRUGS4ZANFZSAYJAONSWG4TFOQQGWZLZ', algorithm: 'SHA1', digits: 6, period: 30, website: '', includeSubdomains: false, category: '', favorite: false },
    { secretRequired: true },
  )
  check('the add form still refuses a name over 200 characters', Boolean(errors.accountName))

  // Which rule each path uses.
  const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  check('vault reads use the saved-record rules', source('src/services/vault.service.ts').includes('isSavedAccountRecord(item)'))
  check('backup restore uses the saved-record rules', source('src/services/backup.service.ts').includes('isSavedAccountRecord(item)'))
  check('imports use the new-record rules', source('src/services/import-preview.ts').includes('.filter(isAccountRecord)'))

  // A locked vault sends add requests through unlock first.
  const app = source('src/components/AuthenticatorApp.tsx')
  const directAdds = [...app.matchAll(/setModal\(\{ mode: 'add'/g)].length
  check('add forms open only through openAdd or after unlock', directAdds === 2 && app.includes("onManual={() => openAdd('manual')}") && app.includes("onScan={() => openAdd('scan')}"))
  check('a waiting add form opens once the vault is unlocked', /if \(gate !== 'unlocked' \|\| !pendingAdd\) return/.test(app))
  check('the lock screen says why it is shown', source('src/components/LockScreen.tsx').includes('notice ?'))

  // An auto-lock closes an open form. Its text comes back after unlocking; the secret key never does.
  const form = source('src/components/AddAccountModal.tsx')
  check('every lock path keeps the text of an open form', (app.match(/closeFormForLock\(\)/g) ?? []).length === 3 && (app.match(/setModal\(null\)/g) ?? []).length === 2)
  check('a kept form never holds the secret key', form.includes("values: Omit<AccountFormValues, 'secret'>") && form.includes('const { secret, ...rest } = values') && /\.\.\.draft\?\.values,\s*secret: '',/.test(form))
  check('a kept edit returns only while its account exists', /keptForm\.mode === 'edit' && !accounts\.some/.test(app))
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} phase 11 check(s) failed`)
  process.exit(1)
}
console.log('phase 11 checks passed')
