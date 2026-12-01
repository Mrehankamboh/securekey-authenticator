import { configureIdleLimit } from '@/services/session.service'

export const SETTINGS_STORAGE_KEY = 'securekey.settings.v1'

export type ThemeChoice = 'dark' | 'light'
export type CodeStyle = 'grouped' | 'plain'
export type AutoLockMinutes = 1 | 5 | 15 | 30
export type ClipboardSeconds = 0 | 15 | 30 | 60

export interface AppSettings {
  theme: ThemeChoice
  autoLockMinutes: AutoLockMinutes
  codeStyle: CodeStyle
  clipboardSeconds: ClipboardSeconds
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  autoLockMinutes: 5,
  codeStyle: 'grouped',
  clipboardSeconds: 0,
}

let current = { ...DEFAULT_SETTINGS }

export function readSettingsSnapshot(): AppSettings {
  return { ...current }
}

export function shouldGroupCodes(): boolean {
  return current.codeStyle !== 'plain'
}

export function clipboardClearDelay(): number {
  return current.clipboardSeconds
}

export async function loadSettings(): Promise<AppSettings> {
  const stored = parseSettings(await readRaw())
  applySettings(stored)
  return stored
}

export async function saveSettings(next: AppSettings): Promise<AppSettings> {
  const stored = parseSettings(next)
  applySettings(stored)
  await writeRaw(stored)
  return stored
}

export function applySettings(next: AppSettings) {
  current = next
  configureIdleLimit(next.autoLockMinutes * 60 * 1000)
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = next.theme
}

function parseSettings(value: unknown): AppSettings {
  const record = isRecord(value) ? value : {}
  return {
    theme: record.theme === 'light' ? 'light' : 'dark',
    autoLockMinutes: lockMinutes(record.autoLockMinutes),
    codeStyle: record.codeStyle === 'plain' ? 'plain' : 'grouped',
    clipboardSeconds: clipboardSeconds(record.clipboardSeconds),
  }
}

function lockMinutes(value: unknown): AutoLockMinutes {
  if (value === 1 || value === 5 || value === 15 || value === 30) return value
  return DEFAULT_SETTINGS.autoLockMinutes
}

function clipboardSeconds(value: unknown): ClipboardSeconds {
  if (value === 0 || value === 15 || value === 30 || value === 60) return value
  return DEFAULT_SETTINGS.clipboardSeconds
}

function chromeLocal(): chrome.storage.LocalStorageArea | null {
  const api = globalThis.chrome
  if (!api?.storage?.local) return null
  return api.storage.local
}

async function readRaw(): Promise<unknown> {
  const local = chromeLocal()
  if (local) return (await local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY]
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

async function writeRaw(settings: AppSettings): Promise<void> {
  const local = chromeLocal()
  if (local) {
    await local.set({ [SETTINGS_STORAGE_KEY]: settings })
    return
  }
  if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
