import { base64ToBytes, bytesToBase64, wipe } from '@/services/bytes'
import { IDLE_LOCK_MS } from '@/services/crypto-params'
import { encryptionService } from '@/services/encryption.service'

export const SESSION_STORAGE_KEY = 'securekey.session.v1'

export interface OpenSession {
  key: CryptoKey
  lastActivity: number
}

interface SessionRecord {
  key: string
  lastActivity: number
}

let lastTouch = 0
let idleLimit = IDLE_LOCK_MS

export function configureIdleLimit(milliseconds: number) {
  if (!Number.isFinite(milliseconds) || milliseconds < 60_000) return
  idleLimit = milliseconds
}

export function isIdle(lastActivity: number, now = Date.now(), limit = idleLimit) {
  return !Number.isFinite(lastActivity) || now - lastActivity >= limit
}

export const sessionService = {
  async read(): Promise<OpenSession | null> {
    const record = await readRecord()
    if (!record) return null
    if (isIdle(record.lastActivity)) {
      await sessionService.clear()
      return null
    }
    try {
      return {
        key: await encryptionService.importKey(base64ToBytes(record.key)),
        lastActivity: record.lastActivity,
      }
    } catch {
      await sessionService.clear()
      return null
    }
  },

  async write(rawKey: Uint8Array): Promise<void> {
    const record: SessionRecord = {
      key: bytesToBase64(rawKey),
      lastActivity: Date.now(),
    }
    wipe(rawKey)
    lastTouch = record.lastActivity
    await writeRecord(record)
  },

  async touch(now = Date.now()): Promise<void> {
    if (now - lastTouch < 10_000) return
    const record = await readRecord()
    if (!record || isIdle(record.lastActivity, now)) return
    record.lastActivity = now
    lastTouch = now
    await writeRecord(record)
  },

  async copyRawKey(): Promise<Uint8Array | null> {
    const record = await readRecord()
    if (!record) return null
    if (isIdle(record.lastActivity)) {
      await sessionService.clear()
      return null
    }
    try {
      return base64ToBytes(record.key)
    } catch {
      return null
    }
  },

  async clear(): Promise<void> {
    lastTouch = 0
    const session = chromeSession()
    if (session) {
      await session.remove(SESSION_STORAGE_KEY)
      return
    }
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_STORAGE_KEY)
  },
}

function chromeSession(): chrome.storage.SessionStorageArea | null {
  const api = globalThis.chrome
  if (!api?.storage?.session) return null
  return api.storage.session
}

async function readRecord(): Promise<SessionRecord | null> {
  const session = chromeSession()
  const value = session
    ? (await session.get(SESSION_STORAGE_KEY))[SESSION_STORAGE_KEY]
    : readSessionStorage()
  if (!isRecord(value)) return null
  if (typeof value.key !== 'string' || typeof value.lastActivity !== 'number') return null
  return { key: value.key, lastActivity: value.lastActivity }
}

async function writeRecord(record: SessionRecord): Promise<void> {
  const session = chromeSession()
  if (session) {
    await session.set({ [SESSION_STORAGE_KEY]: record })
    return
  }
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(record))
}

function readSessionStorage(): unknown {
  if (typeof sessionStorage === 'undefined') return null
  const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
