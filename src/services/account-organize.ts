import type { AccountRecord } from '@/types/account'
import { normalizeSecret } from '@/utils/validation'

export type SortMode = 'manual' | 'name' | 'recent'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function categoryName(account: Pick<AccountRecord, 'category'>): string {
  const name = account.category?.trim()
  return name || 'General'
}

export function categoriesOf(accounts: AccountRecord[]): string[] {
  return [...new Set(accounts.map(categoryName))].sort((left, right) => left.localeCompare(right))
}

export function filterAccounts(
  accounts: AccountRecord[],
  options: { query: string; category: string; favorites: boolean },
): AccountRecord[] {
  const needle = options.query.trim().toLowerCase()
  return accounts.filter((account) => {
    if (options.favorites && account.favorite !== true) return false
    if (options.category && categoryName(account) !== options.category) return false
    if (!needle) return true
    return `${account.issuer} ${account.accountName} ${account.username} ${categoryName(account)}`.toLowerCase().includes(needle)
  })
}

export function sortAccounts(accounts: AccountRecord[], mode: SortMode): AccountRecord[] {
  const copy = accounts.slice()
  if (mode === 'name') {
    copy.sort((left, right) => accountTitle(left).localeCompare(accountTitle(right)) || left.id.localeCompare(right.id))
  } else if (mode === 'recent') {
    copy.sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0) || left.id.localeCompare(right.id))
  } else {
    copy.sort((left, right) => (left.position ?? 0) - (right.position ?? 0) || accountTitle(left).localeCompare(accountTitle(right)))
  }
  return copy
}

export function moveAccount(accounts: AccountRecord[], id: string, direction: -1 | 1): AccountRecord[] {
  const ordered = sortAccounts(accounts, 'manual')
  const index = ordered.findIndex((account) => account.id === id)
  const target = index + direction
  if (index < 0 || target < 0 || target >= ordered.length) return accounts
  const next = ordered.slice()
  const [item] = next.splice(index, 1)
  if (!item) return accounts
  next.splice(target, 0, item)
  return next.map((account, position) => ({ ...account, position }))
}

export function nextPosition(accounts: AccountRecord[]): number {
  if (accounts.length === 0) return 0
  return Math.min(...accounts.map((account) => account.position ?? 0)) - 1
}

export function isRecent(account: Pick<AccountRecord, 'createdAt'>, now = Date.now()): boolean {
  return typeof account.createdAt === 'number' && now - account.createdAt < WEEK_MS
}

export function duplicateKey(account: Pick<AccountRecord, 'issuer' | 'secret'>): string {
  return `${account.issuer.trim().toLowerCase()}\n${normalizeSecret(account.secret)}`
}

export function mergeAccounts(
  existing: AccountRecord[],
  incoming: AccountRecord[],
): { accounts: AccountRecord[]; duplicates: number } {
  const ids = new Set(existing.map((account) => account.id))
  const keys = new Set(existing.map(duplicateKey))
  const added: AccountRecord[] = []
  let duplicates = 0
  for (const account of incoming) {
    const key = duplicateKey(account)
    if (ids.has(account.id) || keys.has(key)) {
      duplicates += 1
      continue
    }
    ids.add(account.id)
    keys.add(key)
    added.push(account)
  }
  return { accounts: [...existing, ...added], duplicates }
}

function accountTitle(account: AccountRecord): string {
  return `${account.issuer} ${account.accountName}`.trim()
}
