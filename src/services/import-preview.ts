import { classifyMigrationAccounts } from '@/services/google-migration'
import type { ClassifiedMigrationAccount, MigrationAccount } from '@/services/google-migration'
import type { ParsedOtpAuth } from '@/services/qr.service'

export type ImportRowStatus = 'valid' | 'duplicate' | 'warning' | 'unsupported' | 'invalid'

export interface ImportPreviewRow {
  id: string
  issuer: string
  accountName: string
  username: string
  status: ImportRowStatus
  detail: string
  selectable: boolean
}

export interface ImportResult {
  detected: number
  valid: number
  selected: number
  duplicates: number
  warnings: number
  unsupported: number
  invalid: number
  saved: false
}

export function isMigrationCode(value: string): boolean {
  return value.trim().toLowerCase().startsWith('otpauth-migration:')
}

export function previewFromClassified(classified: ClassifiedMigrationAccount[]): ImportPreviewRow[] {
  return classified.map((item, index) => {
    if (item.kind === 'import') {
      return row(index, item.account.issuer, item.account.accountName, item.account.username, 'valid', 'Ready to import', true)
    }
    if (item.kind === 'potential-duplicate') {
      return row(index, item.account.issuer, item.account.accountName, item.account.username, 'warning', item.warning, true)
    }
    if (item.kind === 'duplicate') {
      return row(index, item.issuer, item.accountName, '', 'duplicate', 'This account is already saved.', false)
    }
    if (item.kind === 'unsupported') {
      return row(index, item.issuer, item.accountName, '', 'unsupported', item.reason, false)
    }
    return row(index, item.issuer, item.accountName, '', 'invalid', item.reason, false)
  })
}

export function previewFromMigration(accounts: MigrationAccount[], existing: Array<{ issuer: string; secret: string }>): ImportPreviewRow[] {
  return previewFromClassified(classifyMigrationAccounts(accounts, existing))
}

export function previewFromOtp(parsed: ParsedOtpAuth): ImportPreviewRow[] {
  return [row(0, parsed.issuer, parsed.accountName, '', 'valid', 'Ready to import', true)]
}

export function defaultSelectedIds(rows: ImportPreviewRow[]): string[] {
  return rows.filter((item) => item.status === 'valid').map((item) => item.id)
}

export function selectAllValid(rows: ImportPreviewRow[]): string[] {
  return rows.filter((item) => item.selectable).map((item) => item.id)
}

export function skipDuplicateSelection(rows: ImportPreviewRow[], selected: string[]): string[] {
  const warnings = new Set(rows.filter((item) => item.status === 'warning' || item.status === 'duplicate').map((item) => item.id))
  return selected.filter((id) => !warnings.has(id))
}

export function toggleRow(rows: ImportPreviewRow[], selected: string[], id: string): string[] {
  const target = rows.find((item) => item.id === id)
  if (!target?.selectable) return selected
  return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]
}

export function buildImportResult(rows: ImportPreviewRow[], selected: string[]): ImportResult {
  const chosen = new Set(selected)
  return {
    detected: rows.length,
    valid: rows.filter((item) => item.status === 'valid').length,
    selected: rows.filter((item) => item.selectable && chosen.has(item.id)).length,
    duplicates: rows.filter((item) => item.status === 'duplicate').length,
    warnings: rows.filter((item) => item.status === 'warning').length,
    unsupported: rows.filter((item) => item.status === 'unsupported').length,
    invalid: rows.filter((item) => item.status === 'invalid').length,
    saved: false,
  }
}

export function formatQrProgress(received: number, expected: number): string {
  if (expected < 1) return `Received: ${received} QR codes.`
  return `Received: ${received} / ${expected} QR codes.`
}

export function formatMissingQr(indexes: number[]): string {
  if (indexes.length === 0) return ''
  return `Missing QR codes: ${indexes.map((index) => String(index + 1)).join(', ')}.`
}

export function sessionStatusLabel(status: string): string {
  if (status === 'collecting') return 'Collecting QR codes'
  if (status === 'complete') return 'Export complete'
  if (status === 'cancelled') return 'Import cancelled'
  return 'Waiting for a QR code'
}

function row(
  index: number,
  issuer: string,
  accountName: string,
  username: string,
  status: ImportRowStatus,
  detail: string,
  selectable: boolean,
): ImportPreviewRow {
  return {
    id: `import-${index}`,
    issuer,
    accountName: accountName || 'Unnamed account',
    username,
    status,
    detail,
    selectable,
  }
}
