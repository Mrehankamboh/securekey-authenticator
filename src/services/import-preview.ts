import { mergeAccounts, nextPosition } from '@/services/account-organize'
import { isAccountRecord } from '@/services/account-records'
import { classifyMigrationAccounts } from '@/services/google-migration'
import type { ClassifiedMigrationAccount, MigrationAccount } from '@/services/google-migration'
import type { ParsedOtpAuth } from '@/services/qr.service'
import type { AccountRecord, TotpAlgorithm, TotpDigits, TotpPeriod } from '@/types/account'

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

export interface ImportDraft {
  id: string
  accountName: string
  issuer: string
  username: string
  secret: string
  algorithm: TotpAlgorithm
  digits: TotpDigits
  period: TotpPeriod
}

export interface ImportSaveOutcome {
  imported: number
  failed: number
  skippedDuplicates: number
  needsUnlock: boolean
}

export interface VaultImportPlan {
  accounts: AccountRecord[]
  imported: number
  failed: number
  skippedDuplicates: number
}

export interface ImportResult {
  detected: number
  valid: number
  selected: number
  duplicates: number
  warnings: number
  unsupported: number
  invalid: number
  imported: number
  failed: number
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

export function refreshSelectableRows(
  rows: ImportPreviewRow[],
  drafts: ImportDraft[],
  existing: Array<{ issuer: string; secret: string }>,
): ImportPreviewRow[] {
  if (drafts.length === 0 || drafts.some((draft) => draft.secret === '')) return rows
  const reviewed = previewFromClassified(
    classifyMigrationAccounts(
      drafts.map((draft) => ({
        status: 'ready',
        accountName: draft.accountName,
        issuer: draft.issuer,
        username: '',
        secret: draft.secret,
        algorithm: draft.algorithm,
        digits: draft.digits,
        period: 30,
      })),
      existing,
    ),
  )
  const updates = new Map(drafts.map((draft, index) => [draft.id, reviewed[index]]))
  return rows.map((row) => {
    const next = updates.get(row.id)
    if (!next) return row
    return { ...row, status: next.status, detail: next.detail, selectable: next.selectable }
  })
}

export function prepareMigrationPreview(
  accounts: MigrationAccount[],
  existing: Array<{ issuer: string; secret: string }>,
): { rows: ImportPreviewRow[]; drafts: ImportDraft[] } {
  const classified = classifyMigrationAccounts(accounts, existing)
  return { rows: previewFromClassified(classified), drafts: draftsFromClassified(classified) }
}

export function previewFromMigration(accounts: MigrationAccount[], existing: Array<{ issuer: string; secret: string }>): ImportPreviewRow[] {
  return prepareMigrationPreview(accounts, existing).rows
}

export function prepareOtpPreview(parsed: ParsedOtpAuth): { rows: ImportPreviewRow[]; drafts: ImportDraft[] } {
  const rows = previewFromOtp(parsed)
  return {
    rows,
    drafts: [
      {
        id: rows[0]?.id ?? 'import-0',
        accountName: parsed.accountName,
        issuer: parsed.issuer,
        username: '',
        secret: parsed.secret,
        algorithm: parsed.algorithm,
        digits: parsed.digits,
        period: parsed.period,
      },
    ],
  }
}

export function previewFromOtp(parsed: ParsedOtpAuth): ImportPreviewRow[] {
  return [row(0, parsed.issuer, parsed.accountName, '', 'valid', 'Ready to import', true)]
}

export function takeSelectedDrafts(drafts: ImportDraft[], selected: string[]): ImportDraft[] {
  const chosen = new Set(selected)
  return drafts.filter((draft) => chosen.has(draft.id)).map((draft) => ({ ...draft }))
}

export function wipeDraftSecrets(drafts: ImportDraft[]): void {
  for (const draft of drafts) draft.secret = ''
}

export function accountRecordsFromDrafts(drafts: ImportDraft[], ids: string[], createdAt: number, firstPosition: number): AccountRecord[] {
  return drafts.map((draft, index) => ({
    id: ids[index] ?? '',
    accountName: draft.accountName.trim(),
    issuer: draft.issuer.trim(),
    username: draft.username.trim(),
    algorithm: draft.algorithm,
    digits: draft.digits,
    period: draft.period,
    secret: draft.secret,
    position: firstPosition + index,
    createdAt,
  }))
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

export function planVaultImport(drafts: ImportDraft[], existing: AccountRecord[], ids: string[], createdAt: number): VaultImportPlan {
  const records = accountRecordsFromDrafts(drafts, ids, createdAt, 0).filter(isAccountRecord)
  const firstPosition = nextPosition(existing) - Math.max(records.length - 1, 0)
  const positioned = records.map((account, index) => ({ ...account, position: firstPosition + index, createdAt }))
  const merged = mergeAccounts(existing, positioned)
  const imported = merged.accounts.length - existing.length
  return {
    accounts: merged.accounts,
    imported,
    failed: drafts.length - imported - merged.duplicates,
    skippedDuplicates: merged.duplicates,
  }
}

export function buildImportResult(rows: ImportPreviewRow[], selected: string[], outcome: ImportSaveOutcome = { imported: 0, failed: 0, skippedDuplicates: 0, needsUnlock: false }): ImportResult {
  const chosen = new Set(selected)
  return {
    detected: rows.length,
    valid: rows.filter((item) => item.status === 'valid').length,
    selected: rows.filter((item) => item.selectable && chosen.has(item.id)).length,
    duplicates: outcome.skippedDuplicates > 0 ? outcome.skippedDuplicates : rows.filter((item) => item.status === 'duplicate').length,
    warnings: rows.filter((item) => item.status === 'warning').length,
    unsupported: rows.filter((item) => item.status === 'unsupported').length,
    invalid: rows.filter((item) => item.status === 'invalid').length,
    imported: outcome.imported,
    failed: outcome.failed,
  }
}

function draftsFromClassified(classified: ClassifiedMigrationAccount[]): ImportDraft[] {
  const drafts: ImportDraft[] = []
  classified.forEach((item, index) => {
    if (item.kind !== 'import' && item.kind !== 'potential-duplicate') return
    drafts.push({
      id: `import-${index}`,
      accountName: item.account.accountName,
      issuer: item.account.issuer,
      username: item.account.username,
      secret: item.account.secret,
      algorithm: item.account.algorithm,
      digits: item.account.digits,
      period: item.account.period,
    })
  })
  return drafts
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
