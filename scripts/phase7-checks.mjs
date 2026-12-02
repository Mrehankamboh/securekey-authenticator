import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

/**
 * Security fixes: master password before export, master password change,
 * https-only fill, local logos, and the extension CSP.
 */
const store = new Map()
const sessionStore = new Map()

function storageArea(memory) {
  return {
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
}

globalThis.localStorage = storageArea(store)
globalThis.sessionStorage = storageArea(sessionStore)

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const master = 'Horse-battery-9'
const nextMaster = 'Kettle-garden-42'
const backupPassword = 'Lantern-river-7'
const account = {
  id: '22222222-2222-4222-8222-222222222222',
  accountName: 'Example',
  issuer: 'Example',
  username: 'sam@example.com',
  secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA1',
  digits: 6,
  period: 30,
}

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

function walk(directory, files = []) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) walk(path, files)
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) files.push(path)
  }
  return files
}

try {
  const vault = await server.ssrLoadModule('/src/services/vault.service.ts')
  const backup = await server.ssrLoadModule('/src/services/backup.service.ts')
  const fingerprint = await server.ssrLoadModule('/src/services/fingerprint.service.ts')
  const pageUrl = await server.ssrLoadModule('/src/services/page-url.ts')
  const messages = await server.ssrLoadModule('/src/services/assistant-messages.ts')
  const clipboard = await server.ssrLoadModule('/src/services/clipboard.client.ts')
  const encryption = await server.ssrLoadModule('/src/services/encryption.service.ts')
  const storage = await server.ssrLoadModule('/src/services/storage.service.ts')
  const session = await server.ssrLoadModule('/src/services/session.service.ts')

  await vault.vaultService.createPassword(master)
  await vault.vaultService.saveAccounts([account])

  // Export needs the master password, not only an open session.
  const noMaster = await errorOf(() => backup.backupService.createVerifiedBackup('', backupPassword))
  check('export without the master password is refused', noMaster instanceof backup.BackupError)
  const wrongMaster = await errorOf(() => backup.backupService.createVerifiedBackup('Wrong-password-1', backupPassword))
  check('export with a wrong master password is refused', wrongMaster instanceof backup.BackupError && wrongMaster.message === 'Wrong master password.')
  const weakBackup = await errorOf(() => backup.backupService.createVerifiedBackup(master, 'short'))
  check('export still needs a strong backup password', weakBackup instanceof backup.BackupError)
  const file = await backup.backupService.createVerifiedBackup(master, backupPassword)
  const restored = await backup.backupService.openBackup(file, backupPassword)
  check('verified export opens with the backup password', restored.length === 1 && restored[0].secret === account.secret)
  check('verified export hides the secret', !JSON.stringify(file).includes(account.secret))

  // Master password change.
  const weakNext = await errorOf(() => vault.vaultService.changePassword(master, 'short'))
  check('change refuses a weak new password', weakNext instanceof vault.VaultError)
  const sameNext = await errorOf(() => vault.vaultService.changePassword(master, master))
  check('change refuses the same password', sameNext instanceof vault.VaultError)
  const wrongCurrent = await errorOf(() => vault.vaultService.changePassword('Wrong-password-1', nextMaster))
  check('change refuses a wrong current password', wrongCurrent instanceof vault.VaultError && wrongCurrent.message === 'Wrong master password.')

  globalThis.localStorage.setItem(
    fingerprint.FINGERPRINT_STORAGE_KEY,
    JSON.stringify({ version: 1, credentialId: 'AAAA', salt: 'AAAA', iv: 'AAAA', wrappedKey: 'AAAA' }),
  )
  const saltBefore = JSON.parse(globalThis.localStorage.getItem('securekey.vault.v1')).salt
  const changed = await vault.vaultService.changePassword(master, nextMaster)
  const saltAfter = JSON.parse(globalThis.localStorage.getItem('securekey.vault.v1')).salt
  check('change keeps every account', changed.length === 1 && changed[0].secret === account.secret)
  check('change uses a new salt', saltBefore !== saltAfter)
  check('change turns off fingerprint unlock', globalThis.localStorage.getItem(fingerprint.FINGERPRINT_STORAGE_KEY) === null)
  const sessionRows = await vault.vaultService.loadUnlocked()
  check('session stays open with the new key', Array.isArray(sessionRows) && sessionRows.length === 1)
  await vault.vaultService.lock()
  const oldUnlock = await errorOf(() => vault.vaultService.unlock(master))
  check('old master password no longer opens the vault', oldUnlock instanceof vault.VaultError)
  const reopened = await vault.vaultService.unlock(nextMaster)
  check('new master password opens the vault', reopened.length === 1 && reopened[0].secret === account.secret)

  // A page that follows a vault change must not end the session in the gap
  // between saving the new vault and saving the new key.
  const other = await encryption.encryptionService.encrypt(new TextEncoder().encode('{"version":1,"accounts":[]}'), 'Other-password-77')
  await storage.storageService.save(other)
  check('vault change seen mid-update keeps the session', (await vault.vaultService.loadUnlocked(false)) === null && (await session.sessionService.read()) !== null)
  check('a stale key still ends the session by default', (await vault.vaultService.loadUnlocked()) === null && (await session.sessionService.read()) === null)

  // Fill only on https, or http on this computer.
  check('https page can be filled', pageUrl.fillableHostname('https://GitHub.com/login') === 'github.com')
  check('plain http page cannot be filled', pageUrl.fillableHostname('http://github.com/login') === null)
  check('http localhost can be filled', pageUrl.fillableHostname('http://localhost:5173/') === 'localhost')
  check('http loopback can be filled', pageUrl.fillableHostname('http://127.0.0.1:8080/') === '127.0.0.1')
  check('lookalike localhost is refused', pageUrl.fillableHostname('http://localhost.evil.example/') === null)
  check('other schemes are refused', pageUrl.fillableHostname('javascript:alert(1)') === null && pageUrl.fillableHostname('file:///tmp/a.html') === null)
  check('page hostname still reads http', pageUrl.pageHostname('http://example.com/a') === 'example.com')
  check('https-only reason is shown', messages.publicFillReason(pageUrl.INSECURE_PAGE) === pageUrl.INSECURE_PAGE)
  check('https-only detail is shown', messages.publicPageDetail(pageUrl.INSECURE_PAGE) === pageUrl.INSECURE_PAGE)

  check('clipboard delays are allowlisted', clipboard.isClipboardDelay(15) && clipboard.isClipboardDelay(60) && !clipboard.isClipboardDelay(5) && !clipboard.isClipboardDelay('15'))

  // The page script checks its own address and only runs in the top frame.
  const content = readFileSync(join(root, 'src/content/login-assistant.ts'), 'utf8')
  const worker = readFileSync(join(root, 'src/background/service-worker.ts'), 'utf8')
  check('page script rechecks its host before filling', content.includes('pageMatches(message.host)'))
  check('page script runs only in the top frame', content.includes('window === window.top'))
  check('service worker sends codes to the top frame only', /SECUREKEY_FILL', code: request.code, host: hostname }[\s\S]{0,40}TOP_FRAME/.test(worker))

  // No remote address in the interface code.
  const allowedRemote = new Set(['https://*/*', 'http://*/*'])
  const remote = []
  for (const path of walk(join(root, 'src'))) {
    for (const match of readFileSync(path, 'utf8').matchAll(/(?:https?:)?\/\/[a-z0-9*][^\s'"`)]*/gi)) {
      if (!match[0].startsWith('http')) continue
      if (!allowedRemote.has(match[0])) remote.push(`${path}: ${match[0]}`)
    }
  }
  check('source has no remote addresses', remote.length === 0)
  if (remote.length) console.error(remote.join('\n'))

  const manifest = JSON.parse(readFileSync(join(root, 'public/manifest.json'), 'utf8'))
  const csp = manifest.content_security_policy?.extension_pages ?? ''
  check('extension pages have a CSP', csp.includes("script-src 'self'") && csp.includes("object-src 'none'"))
  check('CSP blocks remote images and requests', csp.includes("img-src 'self' data: blob:") && csp.includes("connect-src 'self'") && !/https?:/.test(csp))
  check(
    'clipboard permission is optional',
    JSON.stringify(manifest.optional_permissions) === JSON.stringify(['clipboardWrite']) && !manifest.permissions.includes('clipboardWrite'),
  )
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} phase 7 check(s) failed`)
  process.exit(1)
}
console.log('phase 7 checks passed')
