import type { AccountRecord } from '@/types/account'
import { validateSecret } from '@/utils/validation'

/**
 * Rules for a new or edited account: imports, the add form, and anything else
 * about to be written. Lengths are capped and the secret must be valid Base32.
 */
export function isAccountRecord(value: unknown): value is AccountRecord {
  if (!isSavedAccountRecord(value)) return false
  return (
    value.id.length <= 80 &&
    value.accountName.length <= 200 &&
    value.issuer.length <= 200 &&
    value.username.length <= 200 &&
    validateSecret(value.secret, true) === undefined
  )
}

/**
 * Rules for an account already saved in the vault or in a backup file.
 * Versions before 3 Dec 2026 had no length limits, so this must not be stricter
 * than those versions were when they saved: one older record that fails here
 * would make the whole vault, or the whole backup, refuse to open.
 */
export function isSavedAccountRecord(value: unknown): value is AccountRecord {
  if (typeof value !== 'object' || value === null) return false
  const account = value as Record<string, unknown>
  return (
    typeof account.id === 'string' &&
    account.id.length > 0 &&
    typeof account.accountName === 'string' &&
    typeof account.issuer === 'string' &&
    typeof account.username === 'string' &&
    (account.algorithm === 'SHA1' || account.algorithm === 'SHA256' || account.algorithm === 'SHA512') &&
    (account.digits === 6 || account.digits === 7 || account.digits === 8) &&
    (account.period === 30 || account.period === 60) &&
    typeof account.secret === 'string' &&
    validDomains(account.domains) &&
    (account.includeSubdomains === undefined || typeof account.includeSubdomains === 'boolean') &&
    (account.category === undefined || (typeof account.category === 'string' && account.category.length > 0 && account.category.length <= 32)) &&
    (account.favorite === undefined || typeof account.favorite === 'boolean') &&
    validStamp(account.position) &&
    validStamp(account.createdAt)
  )
}

function validStamp(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value))
}

function validDomains(value: unknown): boolean {
  if (value === undefined) return true
  return Array.isArray(value) && value.length <= 8 && value.every((item) => typeof item === 'string' && item.length > 0 && item.length <= 253)
}

export function copyAccount(account: AccountRecord): AccountRecord {
  return {
    id: account.id,
    accountName: account.accountName,
    issuer: account.issuer,
    username: account.username,
    algorithm: account.algorithm,
    digits: account.digits,
    period: account.period,
    secret: account.secret,
    ...(account.domains && account.domains.length > 0 ? { domains: account.domains.slice(0, 8) } : {}),
    ...(account.includeSubdomains ? { includeSubdomains: true } : {}),
    ...(account.category ? { category: account.category } : {}),
    ...(account.favorite ? { favorite: true } : {}),
    ...(account.position !== undefined ? { position: account.position } : {}),
    ...(account.createdAt !== undefined ? { createdAt: account.createdAt } : {}),
  }
}
