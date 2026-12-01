import { base64ToBytes, bytesToBase64 } from '@/services/bytes'
import { ENCRYPTION_VERSION } from '@/types/encryption'
import type { EncryptedVault } from '@/types/encryption'

export const VAULT_STORAGE_KEY = 'securekey.vault.v1'

export interface VaultStore {
  save(vault: EncryptedVault): Promise<void>
  load(): Promise<EncryptedVault | null>
}

interface PersistedVault {
  storage: 'securekey-vault'
  encrypted: true
  version: typeof ENCRYPTION_VERSION
  kdf: 'PBKDF2'
  hash: 'SHA-256'
  iterations: number
  salt: string
  iv: string
  ciphertext: string
}

export class VaultReadError extends Error {
  constructor() {
    super('The encrypted vault could not be read.')
    this.name = 'VaultReadError'
  }
}

export class VaultWriteError extends Error {
  constructor() {
    super('Accounts could not be saved on this device.')
    this.name = 'VaultWriteError'
  }
}

export const storageService: VaultStore = {
  async save(vault: EncryptedVault): Promise<void> {
    assertStored(vault)
    await writeRaw(toPersisted(vault))
  },
  async load(): Promise<EncryptedVault | null> {
    const raw = await readRaw()
    if (raw == null) return null
    const vault = fromPersisted(raw)
    assertStored(vault)
    return vault
  },
}

function assertStored(vault: EncryptedVault) {
  try {
    if (vault.metadata.version !== ENCRYPTION_VERSION) throw new VaultReadError()
    if (vault.metadata.kdf !== 'PBKDF2' || vault.metadata.hash !== 'SHA-256') throw new VaultReadError()
    if (vault.metadata.salt.byteLength !== 16 || vault.iv.byteLength !== 12) throw new VaultReadError()
    if (vault.ciphertext.byteLength <= 16) throw new VaultReadError()
  } catch (error) {
    if (error instanceof VaultReadError) throw error
    throw new VaultReadError()
  }
}

function toPersisted(vault: EncryptedVault): PersistedVault {
  return {
    storage: 'securekey-vault',
    encrypted: true,
    version: ENCRYPTION_VERSION,
    kdf: 'PBKDF2',
    hash: 'SHA-256',
    iterations: vault.metadata.iterations,
    salt: bytesToBase64(vault.metadata.salt),
    iv: bytesToBase64(vault.iv),
    ciphertext: bytesToBase64(vault.ciphertext),
  }
}

function fromPersisted(value: unknown): EncryptedVault {
  const document = typeof value === 'string' ? parseJson(value) : value
  if (!isRecord(document)) throw new VaultReadError()
  if (document.storage !== 'securekey-vault' || document.encrypted !== true) throw new VaultReadError()
  if (document.kdf !== 'PBKDF2' || document.hash !== 'SHA-256' || document.version !== ENCRYPTION_VERSION) {
    throw new VaultReadError()
  }
  if (typeof document.iterations !== 'number') throw new VaultReadError()
  if (typeof document.salt !== 'string' || typeof document.iv !== 'string' || typeof document.ciphertext !== 'string') {
    throw new VaultReadError()
  }
  try {
    return {
      metadata: {
        version: ENCRYPTION_VERSION,
        kdf: 'PBKDF2',
        hash: 'SHA-256',
        iterations: document.iterations,
        salt: base64ToBytes(document.salt),
      },
      iv: base64ToBytes(document.iv),
      ciphertext: base64ToBytes(document.ciphertext),
    }
  } catch {
    throw new VaultReadError()
  }
}

function chromeLocal(): chrome.storage.LocalStorageArea | null {
  const api = globalThis.chrome
  if (!api?.storage?.local) return null
  return api.storage.local
}

async function readRaw(): Promise<unknown> {
  try {
    const local = chromeLocal()
    if (local) {
      const stored = await local.get(VAULT_STORAGE_KEY)
      return stored[VAULT_STORAGE_KEY]
    }
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(VAULT_STORAGE_KEY)
  } catch {
    throw new VaultReadError()
  }
}

async function writeRaw(document: PersistedVault): Promise<void> {
  try {
    const local = chromeLocal()
    if (local) {
      await local.set({ [VAULT_STORAGE_KEY]: document })
      return
    }
    if (typeof localStorage === 'undefined') throw new VaultWriteError()
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(document))
  } catch (error) {
    if (error instanceof VaultWriteError) throw error
    throw new VaultWriteError()
  }
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
