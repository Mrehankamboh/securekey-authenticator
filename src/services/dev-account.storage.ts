import { copyAccount, isSavedAccountRecord } from '@/services/account-records'
import type { AccountRecord } from '@/types/account'

/**
 * Plaintext accounts saved before a master password existed.
 * Creating the password encrypts them and then deletes this store.
 * Do not reuse this key for the encrypted vault.
 */
export const DEV_ACCOUNT_STORAGE_KEY = 'securekey.dev.accounts.v1'

export const DEV_VAULT_WARNING =
  'DEVELOPMENT ONLY. Not encrypted. Not production storage. Phase 3 must replace this.'

export interface DevVaultDocument {
  storage: 'development-only'
  encrypted: false
  warning: string
  accounts: AccountRecord[]
}

export class DevStorageError extends Error {
  constructor() {
    super('Accounts could not be saved.')
    this.name = 'DevStorageError'
  }
}

export function serializeDevVault(accounts: AccountRecord[]): DevVaultDocument {
  return {
    storage: 'development-only',
    encrypted: false,
    warning: DEV_VAULT_WARNING,
    accounts: accounts.map(copyAccount),
  }
}

export function readDevVault(value: unknown): AccountRecord[] {
  const document = typeof value === 'string' ? parseJson(value) : value
  if (!isRecord(document)) return []
  if (document.storage !== 'development-only' || document.encrypted !== false) return []
  if (!Array.isArray(document.accounts)) return []
  return document.accounts.filter(isSavedAccountRecord)
}

export const devAccountStore = {
  async load(): Promise<AccountRecord[]> {
    try {
      return readDevVault(await readRaw())
    } catch {
      throw new DevStorageError()
    }
  },
  async save(accounts: AccountRecord[]): Promise<void> {
    try {
      await writeRaw(serializeDevVault(accounts))
    } catch (error) {
      if (error instanceof DevStorageError) throw error
      throw new DevStorageError()
    }
  },
  async clear(): Promise<void> {
    const local = chromeLocal()
    if (local) {
      await local.remove(DEV_ACCOUNT_STORAGE_KEY)
      return
    }
    if (typeof localStorage !== 'undefined') localStorage.removeItem(DEV_ACCOUNT_STORAGE_KEY)
  },
}

function chromeLocal(): chrome.storage.LocalStorageArea | null {
  const api = globalThis.chrome
  if (!api?.storage?.local) return null
  return api.storage.local
}

async function readRaw(): Promise<unknown> {
  const local = chromeLocal()
  if (local) {
    const stored = await local.get(DEV_ACCOUNT_STORAGE_KEY)
    return stored[DEV_ACCOUNT_STORAGE_KEY]
  }
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem(DEV_ACCOUNT_STORAGE_KEY)
}

async function writeRaw(document: DevVaultDocument): Promise<void> {
  const local = chromeLocal()
  if (local) {
    await local.set({ [DEV_ACCOUNT_STORAGE_KEY]: document })
    return
  }
  if (typeof localStorage === 'undefined') throw new DevStorageError()
  localStorage.setItem(DEV_ACCOUNT_STORAGE_KEY, JSON.stringify(document))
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
