import { createServer } from 'vite'

const memory = new Map()
globalThis.localStorage = {
  getItem(key) {
    return memory.has(key) ? memory.get(key) : null
  },
  setItem(key, value) {
    memory.set(key, String(value))
  },
  removeItem(key) {
    memory.delete(key)
  },
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const password = 'Horse-battery-9'
const wrong = 'Horse-battery-8'
const secret = 'JBSWY3DPEHPK3PXP'
let failed = 0

function check(name, ok) {
  if (ok) console.log(`ok   ${name}`)
  else {
    failed += 1
    console.error(`FAIL ${name}`)
  }
}

function row(id, issuer, extra = {}) {
  return {
    id,
    accountName: extra.accountName ?? issuer,
    issuer,
    username: extra.username ?? '',
    secret: extra.secret ?? secret,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    ...extra,
    issuer,
    id,
  }
}

try {
  const organize = await server.ssrLoadModule('/src/services/account-organize.ts')
  const backup = await server.ssrLoadModule('/src/services/backup.service.ts')
  const settings = await server.ssrLoadModule('/src/services/settings.service.ts')
  const session = await server.ssrLoadModule('/src/services/session.service.ts')
  const totp = await server.ssrLoadModule('/src/services/totp.service.ts')

  const work = row('a', 'GitHub', { category: 'Work', favorite: true, position: 2, createdAt: 10, accountName: 'Ada' })
  const home = row('b', 'Google', { category: 'Home', position: 0, createdAt: 50, accountName: 'Bea' })
  const general = row('c', 'Microsoft', { position: 1, createdAt: Date.now(), accountName: 'Cara' })
  const accounts = [work, home, general]

  check('groups include general', organize.categoriesOf(accounts).join(',') === 'General,Home,Work')
  check('search matches issuer', organize.filterAccounts(accounts, { query: 'git', category: '', favorites: false }).length === 1)
  check('search matches account name', organize.filterAccounts(accounts, { query: 'bea', category: '', favorites: false })[0]?.id === 'b')
  check('category filter', organize.filterAccounts(accounts, { query: '', category: 'Work', favorites: false })[0]?.id === 'a')
  check('favorites filter', organize.filterAccounts(accounts, { query: '', category: '', favorites: true }).length === 1)
  const byName = organize.sortAccounts(accounts, 'name').map((account) => account.issuer)
  check('alphabetical sort', byName.join(',') === 'GitHub,Google,Microsoft')
  const recent = organize.sortAccounts(accounts, 'recent').map((account) => account.id)
  check('recent sort', recent[0] === 'c' && recent[2] === 'a')
  const moved = organize.moveAccount(accounts, 'c', -1)
  check('reorder', moved.map((account) => account.id).join(',') === 'c,b,a')
  check('new accounts sort first', organize.nextPosition(accounts) < Math.min(...accounts.map((account) => account.position)))
  check('recent badge', organize.isRecent(general) && !organize.isRecent(work, 10 + 8 * 24 * 60 * 60 * 1000))

  const sameSecret = row('d', ' github ', { secret: 'jbsw y3dp ehpk 3pxp' })
  const sameId = row('a', 'Other', { secret: 'KRSXG5CTMVRXEZLU' })
  const fresh = row('e', 'Slack', { secret: 'KRSXG5CTMVRXEZLU' })
  const merged = organize.mergeAccounts(accounts, [sameSecret, sameId, fresh])
  check('duplicate detection', merged.duplicates === 2 && merged.accounts.some((account) => account.id === 'e'))
  check('duplicate does not replace', merged.accounts.filter((account) => account.id === 'a').length === 1)

  const file = await backup.backupService.createBackup([work], password, 1_700_000_000_000)
  const exported = JSON.stringify(file)
  check('backup format', file.format === 'securekey-backup' && file.version === 1 && file.iterations === 600000)
  check('backup hides the secret', !exported.includes(secret) && !exported.includes('accounts'))
  const opened = await backup.backupService.openBackup(file, password)
  check('backup import', opened.length === 1 && opened[0].issuer === 'GitHub' && opened[0].category === 'Work')

  let wrongMessage = ''
  try {
    await backup.backupService.openBackup(file, wrong)
  } catch (error) {
    wrongMessage = error instanceof backup.BackupError ? error.message : 'other'
  }
  check('wrong backup password', wrongMessage === 'Wrong backup password.')

  let damaged = ''
  try {
    await backup.backupService.openBackup({ format: 'securekey-backup', accounts: [work] }, password)
  } catch (error) {
    damaged = error instanceof backup.BackupError ? error.message : 'other'
  }
  check('plaintext backup is rejected', damaged === 'The backup file is damaged.')

  let invalid = ''
  try {
    await backup.backupService.openBackup({ hello: true }, password)
  } catch (error) {
    invalid = error instanceof backup.BackupError ? error.message : 'other'
  }
  check('invalid backup is rejected', invalid === 'The backup file is damaged.')

  const malformed = await backup.backupService.createBackup([{ ...work, issuer: 4 }], password)
  let malformedMessage = ''
  try {
    await backup.backupService.openBackup(malformed, password)
  } catch (error) {
    malformedMessage = error instanceof backup.BackupError ? error.message : 'other'
  }
  check('malformed account is rejected', malformedMessage === 'The backup file is damaged.')

  const tampered = { ...file, ciphertext: flipBase64(file.ciphertext) }
  let tamperMessage = ''
  try {
    await backup.backupService.openBackup(tampered, password)
  } catch (error) {
    tamperMessage = error instanceof backup.BackupError ? error.message : 'other'
  }
  check('tampered backup is rejected', tamperMessage === 'Wrong backup password.' || tamperMessage === 'The backup file is damaged.')

  await settings.saveSettings({ theme: 'light', autoLockMinutes: 1, codeStyle: 'plain', clipboardSeconds: 30 })
  const stored = await settings.loadSettings()
  check(
    'settings persist',
    stored.theme === 'light' && stored.autoLockMinutes === 1 && stored.codeStyle === 'plain' && stored.clipboardSeconds === 30,
  )
  memory.set(settings.SETTINGS_STORAGE_KEY, JSON.stringify({ theme: 'blue', autoLockMinutes: 9, codeStyle: 'wide', clipboardSeconds: 4 }))
  const fallback = await settings.loadSettings()
  check('invalid settings fall back', fallback.theme === 'dark' && fallback.autoLockMinutes === 5 && fallback.codeStyle === 'grouped')
  session.configureIdleLimit(60_000)
  check('auto-lock setting is used', session.isIdle(Date.now() - 60_000) === true && session.isIdle(Date.now() - 20_000) === false)

  const code = totp.totpService.generate({
    secret,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    timestamp: 1_700_000_000_000,
  })
  check('otp still generates', /^\d{6}$/.test(code))
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} phase 5 check(s) failed`)
  process.exit(1)
}
console.log('phase 5 checks passed')

function flipBase64(value) {
  const last = value.length - 1
  const next = value[last] === 'A' ? 'B' : 'A'
  return `${value.slice(0, last)}${next}`
}
