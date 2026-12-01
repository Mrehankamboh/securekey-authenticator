import { createServer } from 'vite'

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

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const password = 'Horse-battery-9'
const wrong = 'Horse-battery-8'
const account = {
  id: '11111111-1111-4111-8111-111111111111',
  accountName: 'GitHub',
  issuer: 'GitHub',
  username: 'ada@example.com',
  secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA1',
  digits: 6,
  period: 30,
}

let failed = 0
function check(name, ok) {
  if (!ok) {
    failed += 1
    console.error(`FAIL ${name}`)
  } else {
    console.log(`ok   ${name}`)
  }
}

try {
  const passwordPolicy = await server.ssrLoadModule('/src/utils/password.ts')
  const params = await server.ssrLoadModule('/src/services/crypto-params.ts')
  const encryption = await server.ssrLoadModule('/src/services/encryption.service.ts')
  const storage = await server.ssrLoadModule('/src/services/storage.service.ts')
  const session = await server.ssrLoadModule('/src/services/session.service.ts')
  const vault = await server.ssrLoadModule('/src/services/vault.service.ts')
  const backup = await server.ssrLoadModule('/src/services/backup.service.ts')
  const dev = await server.ssrLoadModule('/src/services/dev-account.storage.ts')
  const totp = await server.ssrLoadModule('/src/services/totp.service.ts')

  check('rejects a short password', passwordPolicy.checkPassword('short').ok === false)
  check('accepts a mixed password', passwordPolicy.checkPassword(password).ok === true)
  check('idle helper', session.isIdle(0, params.IDLE_LOCK_MS + 1, params.IDLE_LOCK_MS))

  await dev.devAccountStore.save([account])
  const created = await vault.vaultService.createPassword(password)
  check('setup migrates the account', created.length === 1 && created[0].secret === account.secret)
  check('plaintext store is removed', (await dev.devAccountStore.load()).length === 0)

  const raw = globalThis.localStorage.getItem(storage.VAULT_STORAGE_KEY) ?? ''
  check('vault is marked encrypted', raw.includes('"encrypted":true'))
  check('password is not stored', !raw.includes(password))
  check('secret is not stored', !raw.includes(account.secret))
  check('starts unlocked', (await vault.vaultService.status()) === 'unlocked')
  const liveSession = JSON.parse(globalThis.sessionStorage.getItem(session.SESSION_STORAGE_KEY) ?? 'null')
  liveSession.lastActivity = Date.now() - params.IDLE_LOCK_MS - 1_000
  globalThis.sessionStorage.setItem(session.SESSION_STORAGE_KEY, JSON.stringify(liveSession))
  check('idle session is cleared', (await session.sessionService.read()) === null)
  await vault.vaultService.unlock(password)

  const sample = new TextEncoder().encode('alpha')
  const first = await encryption.encryptionService.encrypt(sample, password)
  const second = await encryption.encryptionService.encrypt(sample, password)
  check('salt is 16 bytes', first.metadata.salt.byteLength === params.SALT_BYTES)
  check('iv is 12 bytes', first.iv.byteLength === params.IV_BYTES)
  check('iterations are fixed', first.metadata.iterations === params.PBKDF2_ITERATIONS)
  check('each setup uses a new salt', !sameBytes(first.metadata.salt, second.metadata.salt))
  check('each encryption uses a new iv', !sameBytes(first.iv, second.iv))

  const rawKey = await encryption.encryptionService.exportKey(password, first.metadata)
  const key = await encryption.encryptionService.importKey(rawKey)
  const again = await encryption.encryptionService.encryptWithKey(sample, key, first.metadata)
  check('later encryption keeps the salt', sameBytes(again.metadata.salt, first.metadata.salt))
  check('later encryption changes the iv', !sameBytes(again.iv, first.iv))
  const openedText = new TextDecoder().decode(await encryption.encryptionService.decrypt(again, password))
  check('round trip', openedText === 'alpha')

  let rejected = false
  try {
    const damaged = { ...again, ciphertext: flip(again.ciphertext) }
    await encryption.encryptionService.decrypt(damaged, password)
  } catch (error) {
    rejected = error instanceof encryption.DecryptionError
  }
  check('tampered ciphertext is rejected', rejected)

  let wrongRejected = false
  try {
    await vault.vaultService.unlock(wrong)
  } catch (error) {
    wrongRejected = error instanceof vault.VaultError && error.message === 'Wrong master password.' && !error.message.includes(wrong)
  }
  check('wrong password is rejected', wrongRejected)

  await vault.vaultService.lock()
  check('manual lock closes the vault', (await vault.vaultService.loadUnlocked()) === null)
  check('locked session has no key to wrap', (await session.sessionService.copyRawKey()) === null)
  let lockedSave = false
  try {
    await vault.vaultService.saveAccounts([])
  } catch {
    lockedSave = true
  }
  check('locked vault refuses changes', lockedSave)

  const opened = await vault.vaultService.unlock(password)
  const code = totp.totpService.generate({
    secret: opened[0].secret,
    algorithm: opened[0].algorithm,
    digits: opened[0].digits,
    period: opened[0].period,
    timestamp: 1_700_000_000_000,
  })
  check('otp works after unlock', /^\d{6}$/.test(code))
  const copiedKey = await session.sessionService.copyRawKey()
  check('unlocked session keeps a 32 byte key', copiedKey?.byteLength === 32)
  if (copiedKey) copiedKey.fill(0)

  const edited = [{ ...opened[0], issuer: 'GitLab' }]
  await vault.vaultService.saveAccounts(edited)
  const reloaded = await vault.vaultService.loadUnlocked()
  check('encrypted edits persist', reloaded?.[0]?.issuer === 'GitLab')

  const exported = await backup.backupService.exportEncryptedVault()
  const exportedText = JSON.stringify({
    ciphertext: [...exported.ciphertext],
    iv: [...exported.iv],
    salt: [...exported.metadata.salt],
  })
  check('backup stays encrypted', exported.ciphertext.byteLength > 16 && !exportedText.includes(account.secret))
  await backup.backupService.restoreEncryptedVault(exported)
  check('restore locks the session', (await vault.vaultService.status()) === 'locked')
  const restored = await vault.vaultService.unlock(password)
  check('restored vault still opens', restored[0]?.issuer === 'GitLab')

  const fingerprint = await server.ssrLoadModule('/src/services/fingerprint.service.ts')
  const fingerprintCrypto = await server.ssrLoadModule('/src/services/fingerprint-crypto.ts')
  const deviceSecret = crypto.getRandomValues(new Uint8Array(32))
  const vaultKey = crypto.getRandomValues(new Uint8Array(32))
  const wrappedKey = await fingerprintCrypto.wrapVaultKey(vaultKey, deviceSecret)
  const openedKey = await fingerprintCrypto.unwrapVaultKey(wrappedKey, deviceSecret)
  check('fingerprint wrap restores the vault key', sameBytes(openedKey, vaultKey))
  check('fingerprint wrap hides the vault key', !sameBytes(wrappedKey.ciphertext, vaultKey))
  let tamperedWrap = false
  try {
    await fingerprintCrypto.unwrapVaultKey({ iv: wrappedKey.iv, ciphertext: flip(wrappedKey.ciphertext) }, deviceSecret)
  } catch (error) {
    tamperedWrap = error instanceof Error && error.message === 'The fingerprint unlock could not be read.'
  }
  check('tampered fingerprint wrap is rejected', tamperedWrap)
  deviceSecret.fill(0)
  vaultKey.fill(0)
  openedKey.fill(0)

  let unavailable = false
  try {
    await fingerprint.fingerprintService.enable()
  } catch (error) {
    unavailable = error instanceof fingerprint.FingerprintError && error.message === 'Fingerprint unlock is not available on this device.'
  }
  check('fingerprint stays off without a device authenticator', unavailable)
  let missing = false
  try {
    await vault.vaultService.unlockWithFingerprint()
  } catch (error) {
    missing = error instanceof vault.VaultError && error.message === 'Fingerprint unlock is not turned on.'
  }
  check('fingerprint unlock requires the option first', missing)
  check('fingerprint record is absent', globalThis.localStorage.getItem(fingerprint.FINGERPRINT_STORAGE_KEY) === null)
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} security check(s) failed`)
  process.exit(1)
}
console.log('phase 3 security checks passed')

function sameBytes(left, right) {
  if (left.byteLength !== right.byteLength) return false
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false
  }
  return true
}

function flip(bytes) {
  const next = new Uint8Array(bytes)
  next[next.byteLength - 1] ^= 1
  return next
}
