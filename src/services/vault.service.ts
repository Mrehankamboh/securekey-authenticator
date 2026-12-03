import { copyAccount, isSavedAccountRecord } from '@/services/account-records'
import { wipe } from '@/services/bytes'
import { checkPassword } from '@/utils/password'
import { devAccountStore } from '@/services/dev-account.storage'
import { DecryptionError } from '@/services/encryption.service'
import { encryptionService } from '@/services/encryption.service'
import { FingerprintError, fingerprintService } from '@/services/fingerprint.service'
import { sessionService } from '@/services/session.service'
import { storageService } from '@/services/storage.service'
import type { AccountRecord } from '@/types/account'
import type { EncryptedVault } from '@/types/encryption'

export type VaultStatus = 'setup' | 'locked' | 'unlocked'

export class VaultError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VaultError'
  }
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export const vaultService = {
  async status(): Promise<VaultStatus> {
    const stored = await storageService.load()
    if (!stored) return 'setup'
    const session = await sessionService.read()
    return session ? 'unlocked' : 'locked'
  },

  async pendingPlainAccounts(): Promise<number> {
    if (await storageService.load()) return 0
    const rows = await devAccountStore.load().catch(() => [])
    return rows.length
  },

  async createPassword(password: string): Promise<AccountRecord[]> {
    const strength = checkPassword(password)
    if (!strength.ok) throw new VaultError(strength.message ?? 'Choose a stronger master password.')
    if (await storageService.load()) throw new VaultError('A master password is already set.')

    const accounts = (await devAccountStore.load().catch(() => [])).map(copyAccount)
    const vault = await encryptAccounts(accounts, password)
    await storageService.save(vault)
    await rememberKey(password, vault)
    await devAccountStore.clear()
    return accounts
  },

  async unlock(password: string): Promise<AccountRecord[]> {
    const stored = await storageService.load()
    if (!stored) throw new VaultError('Set a master password first.')
    let plain: Uint8Array
    try {
      plain = await encryptionService.decrypt(stored, password)
    } catch (error) {
      if (error instanceof DecryptionError) throw new VaultError('Wrong master password.')
      throw new VaultError('The encrypted vault could not be read.')
    }
    try {
      const accounts = decodeAccounts(plain)
      await rememberKey(password, stored)
      await devAccountStore.clear()
      return accounts
    } finally {
      wipe(plain)
    }
  },

  async unlockWithFingerprint(): Promise<AccountRecord[]> {
    const stored = await storageService.load()
    if (!stored) throw new VaultError('Set a master password first.')
    let raw: Uint8Array
    try {
      raw = await fingerprintService.revealKey()
    } catch (error) {
      if (error instanceof FingerprintError) throw new VaultError(error.message)
      throw new VaultError('Fingerprint unlock could not open the vault. Use your master password.')
    }
    try {
      const key = await encryptionService.importKey(raw)
      let plain: Uint8Array
      try {
        plain = await encryptionService.decryptWithKey(stored, key)
      } catch {
        throw new VaultError('Fingerprint unlock could not open the vault. Use your master password.')
      }
      try {
        const accounts = decodeAccounts(plain)
        await sessionService.write(raw)
        return accounts
      } finally {
        wipe(plain)
      }
    } catch (error) {
      wipe(raw)
      if (error instanceof VaultError) throw error
      throw new VaultError('Fingerprint unlock could not open the vault. Use your master password.')
    }
  },

  async lock(): Promise<void> {
    await sessionService.clear()
  },

  /**
   * Opens the vault with the master password itself, not the unlock session.
   * Export uses this so a browser left unlocked cannot copy every secret.
   */
  async accountsForPassword(password: string): Promise<AccountRecord[]> {
    const stored = await storageService.load()
    if (!stored) throw new VaultError('Set a master password first.')
    let plain: Uint8Array
    try {
      plain = await encryptionService.decrypt(stored, password)
    } catch (error) {
      if (error instanceof DecryptionError) throw new VaultError('Wrong master password.')
      throw new VaultError('The encrypted vault could not be read.')
    }
    try {
      return decodeAccounts(plain)
    } finally {
      wipe(plain)
    }
  },

  /**
   * Re-encrypts the vault under a new master password with a new salt.
   * Fingerprint unlock is turned off because it holds the old key.
   */
  async changePassword(current: string, next: string): Promise<AccountRecord[]> {
    const strength = checkPassword(next)
    if (!strength.ok) throw new VaultError(strength.message ?? 'Choose a stronger master password.')
    if (current === next) throw new VaultError('The new master password must be different.')
    const accounts = await vaultService.accountsForPassword(current)
    const vault = await encryptAccounts(accounts, next)
    await storageService.save(vault)
    await rememberKey(next, vault)
    await fingerprintService.disable()
    return accounts
  },

  /**
   * Opens the vault with the unlock session. By default a key that no longer
   * opens the vault ends the session. A page that only follows a vault change
   * passes false: during a password change the new vault is saved a moment
   * before the new key, and that gap must not lock the user out.
   */
  async loadUnlocked(clearOnFailure = true): Promise<AccountRecord[] | null> {
    const session = await sessionService.read()
    if (!session) return null
    const stored = await storageService.load()
    if (!stored) {
      if (clearOnFailure) await sessionService.clear()
      return null
    }
    try {
      const plain = await encryptionService.decryptWithKey(stored, session.key)
      try {
        return decodeAccounts(plain)
      } finally {
        wipe(plain)
      }
    } catch {
      if (clearOnFailure) await sessionService.clear()
      return null
    }
  },

  async saveAccounts(accounts: AccountRecord[]): Promise<void> {
    const session = await sessionService.read()
    if (!session) throw new VaultError('Unlock the extension first.')
    const stored = await storageService.load()
    if (!stored) throw new VaultError('Set a master password first.')
    const payload = encodeAccounts(accounts)
    try {
      const vault = await encryptionService.encryptWithKey(payload, session.key, stored.metadata)
      await storageService.save(vault)
    } finally {
      wipe(payload)
    }
  },

  touch(): Promise<void> {
    return sessionService.touch()
  },
}

async function encryptAccounts(accounts: AccountRecord[], password: string): Promise<EncryptedVault> {
  const payload = encodeAccounts(accounts)
  try {
    return await encryptionService.encrypt(payload, password)
  } finally {
    wipe(payload)
  }
}

async function rememberKey(password: string, vault: EncryptedVault) {
  const raw = await encryptionService.exportKey(password, vault.metadata)
  await sessionService.write(raw)
}

function encodeAccounts(accounts: AccountRecord[]): Uint8Array {
  const payload = {
    version: 1,
    accounts: accounts.map(copyAccount),
  }
  return textEncoder.encode(JSON.stringify(payload))
}

function decodeAccounts(payload: Uint8Array): AccountRecord[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(textDecoder.decode(payload)) as unknown
  } catch {
    throw new VaultError('The encrypted vault could not be read.')
  }
  if (typeof parsed !== 'object' || parsed === null) throw new VaultError('The encrypted vault could not be read.')
  const document = parsed as Record<string, unknown>
  if (document.version !== 1 || !Array.isArray(document.accounts)) {
    throw new VaultError('The encrypted vault could not be read.')
  }
  return document.accounts.map((item) => {
    if (!isSavedAccountRecord(item)) throw new VaultError('The encrypted vault could not be read.')
    return copyAccount(item)
  })
}
