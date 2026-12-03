import { copyAccount, isSavedAccountRecord } from '@/services/account-records'
import { wipe, base64ToBytes, bytesToBase64 } from '@/services/bytes'
import { PBKDF2_ITERATIONS } from '@/services/crypto-params'
import { DecryptionError, encryptionService } from '@/services/encryption.service'
import { sessionService } from '@/services/session.service'
import { storageService } from '@/services/storage.service'
import { VaultError, vaultService } from '@/services/vault.service'
import { checkPassword } from '@/utils/password'
import type { AccountRecord } from '@/types/account'
import { ENCRYPTION_VERSION } from '@/types/encryption'
import type { EncryptedVault } from '@/types/encryption'

/**
 * Phase 5 can export and restore this encrypted vault.
 * The result is ciphertext. It never includes the master password or plaintext secrets.
 * Restoring a vault locks the extension because the previous unlock key may not match.
 */
export const BACKUP_FORMAT = 'securekey-backup'
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  kdf: 'PBKDF2'
  hash: 'SHA-256'
  iterations: number
  salt: string
  iv: string
  ciphertext: string
  createdAt: number
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export const backupService = {
  async exportEncryptedVault(): Promise<EncryptedVault | null> {
    return storageService.load()
  },

  async restoreEncryptedVault(vault: EncryptedVault): Promise<void> {
    await storageService.save(vault)
    await sessionService.clear()
  },

  /**
   * Encrypts accounts with the backup password. This key is not the master password.
   * The file contains ciphertext only.
   */
  async createBackup(accounts: AccountRecord[], password: string, createdAt = Date.now()): Promise<BackupFile> {
    const strength = checkPassword(password)
    if (!strength.ok) throw new BackupError(strength.message ?? 'Choose a stronger backup password.')
    const payload = textEncoder.encode(JSON.stringify({ version: BACKUP_VERSION, accounts: accounts.map(copyAccount) }))
    try {
      const encrypted = await encryptionService.encrypt(payload, password)
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        kdf: 'PBKDF2',
        hash: 'SHA-256',
        iterations: encrypted.metadata.iterations,
        salt: bytesToBase64(encrypted.metadata.salt),
        iv: bytesToBase64(encrypted.iv),
        ciphertext: bytesToBase64(encrypted.ciphertext),
        createdAt,
      }
    } finally {
      wipe(payload)
    }
  },

  /**
   * Checks the master password again, then encrypts what the vault holds with the backup password.
   * An open session alone is not enough to take every secret off the device.
   */
  async createVerifiedBackup(masterPassword: string, backupPassword: string, createdAt = Date.now()): Promise<BackupFile> {
    const strength = checkPassword(backupPassword)
    if (!strength.ok) throw new BackupError(strength.message ?? 'Choose a stronger backup password.')
    if (!masterPassword) throw new BackupError('Enter your master password.')
    let accounts: AccountRecord[]
    try {
      accounts = await vaultService.accountsForPassword(masterPassword)
    } catch (error) {
      if (error instanceof VaultError) throw new BackupError(error.message)
      throw new BackupError('The backup could not be created.')
    }
    return backupService.createBackup(accounts, backupPassword, createdAt)
  },

  async openBackup(value: unknown, password: string): Promise<AccountRecord[]> {
    const encrypted = backupToVault(value)
    let plain: Uint8Array
    try {
      plain = await encryptionService.decrypt(encrypted, password)
    } catch (error) {
      if (error instanceof DecryptionError) throw new BackupError('Wrong backup password.')
      throw new BackupError('The backup file is damaged.')
    }
    try {
      return decodeBackupAccounts(plain)
    } finally {
      wipe(plain)
    }
  },
}

function backupToVault(value: unknown): EncryptedVault {
  if (!isRecord(value)) throw new BackupError('The backup file is damaged.')
  if ('accounts' in value || 'secret' in value) throw new BackupError('The backup file is damaged.')
  if (value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION) throw new BackupError('The backup file is damaged.')
  if (value.kdf !== 'PBKDF2' || value.hash !== 'SHA-256' || value.iterations !== PBKDF2_ITERATIONS) {
    throw new BackupError('The backup file is damaged.')
  }
  if (typeof value.salt !== 'string' || typeof value.iv !== 'string' || typeof value.ciphertext !== 'string') {
    throw new BackupError('The backup file is damaged.')
  }
  try {
    const salt = base64ToBytes(value.salt)
    const iv = base64ToBytes(value.iv)
    const ciphertext = base64ToBytes(value.ciphertext)
    if (salt.byteLength !== 16 || iv.byteLength !== 12 || ciphertext.byteLength <= 16) throw new BackupError('The backup file is damaged.')
    return {
      metadata: {
        version: ENCRYPTION_VERSION,
        kdf: 'PBKDF2',
        hash: 'SHA-256',
        iterations: PBKDF2_ITERATIONS,
        salt,
      },
      iv,
      ciphertext,
    }
  } catch (error) {
    if (error instanceof BackupError) throw error
    throw new BackupError('The backup file is damaged.')
  }
}

function decodeBackupAccounts(payload: Uint8Array): AccountRecord[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(textDecoder.decode(payload)) as unknown
  } catch {
    throw new BackupError('The backup file is damaged.')
  }
  if (!isRecord(parsed) || parsed.version !== BACKUP_VERSION || !Array.isArray(parsed.accounts)) {
    throw new BackupError('The backup file is damaged.')
  }
  return parsed.accounts.map((item) => {
    if (!isSavedAccountRecord(item)) throw new BackupError('The backup file is damaged.')
    return copyAccount(item)
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
