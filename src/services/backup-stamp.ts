const STAMP_KEY = 'securekey.backup.stamp.v1'

export async function rememberBackup(at = Date.now()): Promise<void> {
  const local = globalThis.chrome?.storage?.local
  if (local) {
    await local.set({ [STAMP_KEY]: at })
    return
  }
  if (typeof localStorage !== 'undefined') localStorage.setItem(STAMP_KEY, String(at))
}

export async function readBackupStamp(): Promise<number | null> {
  const local = globalThis.chrome?.storage?.local
  if (local) {
    const stored = await local.get(STAMP_KEY)
    const value = stored[STAMP_KEY]
    if (typeof value === 'number' && Number.isFinite(value)) return value
  }
  if (typeof localStorage === 'undefined') return null
  const raw = Number(localStorage.getItem(STAMP_KEY))
  return Number.isFinite(raw) && raw > 0 ? raw : null
}

export function formatAgo(at: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}
