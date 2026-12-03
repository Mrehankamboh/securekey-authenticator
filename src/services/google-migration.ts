import { duplicateKey } from '@/services/account-organize'
import { ProtoError, readProtoFields, varintToNumber } from '@/services/protobuf-wire'
import type { ProtoField } from '@/services/protobuf-wire'
import type { TotpAlgorithm, TotpDigits } from '@/types/account'
import { normalizeSecret, validateSecret } from '@/utils/validation'

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const MAX_PAYLOAD_BYTES = 64 * 1024
const MAX_ACCOUNTS = 100
export class MigrationParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MigrationParseError'
  }
}

export interface MigrationBatchInfo {
  version: number
  batchSize: number
  batchIndex: number
  batchId: number
  metadataMissing: boolean
}

export interface ReadyMigrationAccount {
  status: 'ready'
  accountName: string
  issuer: string
  username: ''
  secret: string
  algorithm: TotpAlgorithm
  digits: TotpDigits
  period: 30
}

export interface UnsupportedMigrationAccount {
  status: 'unsupported'
  accountName: string
  issuer: string
  reason: string
}

export interface InvalidMigrationAccount {
  status: 'invalid'
  accountName: string
  issuer: string
  reason: string
}

export type MigrationAccount = ReadyMigrationAccount | UnsupportedMigrationAccount | InvalidMigrationAccount

export interface MigrationPayloadResult {
  batch: MigrationBatchInfo
  accounts: MigrationAccount[]
}

export const POTENTIAL_DUPLICATE_WARNING = 'This secret is already saved under a different issuer.'

export type ClassifiedMigrationAccount =
  | { kind: 'import'; account: ReadyMigrationAccount }
  | { kind: 'duplicate'; accountName: string; issuer: string }
  | { kind: 'potential-duplicate'; account: ReadyMigrationAccount; warning: string }
  | { kind: 'unsupported'; accountName: string; issuer: string; reason: string }
  | { kind: 'invalid'; accountName: string; issuer: string; reason: string }

export function parseMigrationUri(uri: string): MigrationPayloadResult {
  const trimmed = uri.trim()
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new MigrationParseError('This is not a Google Authenticator export code.')
  }
  if (parsed.protocol !== 'otpauth-migration:' || parsed.hostname.toLowerCase() !== 'offline') {
    throw new MigrationParseError('This is not a Google Authenticator export code.')
  }
  const data = readDataParameter(parsed.search)
  if (!data) throw new MigrationParseError('This export code is missing its data.')
  return parseMigrationPayload(decodeMigrationData(data))
}

export function parseMigrationPayload(bytes: Uint8Array): MigrationPayloadResult {
  if (bytes.length === 0 || bytes.length > MAX_PAYLOAD_BYTES) {
    throw new MigrationParseError('This migration code is damaged.')
  }
  try {
    return readMigrationPayload(bytes)
  } catch (error) {
    if (error instanceof MigrationParseError) throw error
    throw new MigrationParseError('This migration code is damaged.')
  }
}

function readMigrationPayload(bytes: Uint8Array): MigrationPayloadResult {
  const fields = readProtoFields(bytes)
  const messages: Uint8Array[] = []
  let version = 0
  let batchSize = 0
  let batchIndex = 0
  let batchId = 0
  for (const field of fields) {
    if (field.number === 1 && field.wire === 2 && field.bytes) {
      messages.push(field.bytes)
      continue
    }
    if (field.wire !== 0) continue
    if (field.number === 2) version = varintToNumber(field.varint)
    else if (field.number === 3) batchSize = varintToNumber(field.varint)
    else if (field.number === 4) batchIndex = varintToNumber(field.varint)
    else if (field.number === 5) batchId = varintToNumber(field.varint)
  }
  if (messages.length > MAX_ACCOUNTS) {
    throw new MigrationParseError('This migration code contains too many accounts.')
  }

  return {
    batch: {
      version,
      batchSize,
      batchIndex,
      batchId,
      metadataMissing: batchSize < 1,
    },
    accounts: messages.map(parseOtpParameters),
  }
}

export function classifyMigrationAccounts(
  accounts: MigrationAccount[],
  existing: Array<{ issuer: string; secret: string }>,
): ClassifiedMigrationAccount[] {
  const seen = existing.map((account) => ({
    issuer: account.issuer,
    secret: normalizeSecret(account.secret),
  }))
  const classified: ClassifiedMigrationAccount[] = []

  for (const account of accounts) {
    if (account.status === 'unsupported') {
      classified.push({
        kind: 'unsupported',
        accountName: account.accountName,
        issuer: account.issuer,
        reason: account.reason,
      })
      continue
    }
    if (account.status === 'invalid') {
      classified.push({
        kind: 'invalid',
        accountName: account.accountName,
        issuer: account.issuer,
        reason: account.reason,
      })
      continue
    }

    const key = duplicateKey(account)
    const exact = seen.some((item) => duplicateKey(item) === key)
    if (exact) {
      classified.push({ kind: 'duplicate', accountName: account.accountName, issuer: account.issuer })
      continue
    }
    const secret = normalizeSecret(account.secret)
    const issuer = account.issuer.trim().toLowerCase()
    const potential = seen.some(
      (item) => normalizeSecret(item.secret) === secret && item.issuer.trim().toLowerCase() !== issuer,
    )
    seen.push({ issuer: account.issuer, secret })
    if (potential) {
      classified.push({ kind: 'potential-duplicate', account, warning: POTENTIAL_DUPLICATE_WARNING })
      continue
    }
    classified.push({ kind: 'import', account })
  }

  return classified
}

function parseOtpParameters(bytes: Uint8Array): MigrationAccount {
  let fields: ProtoField[]
  try {
    fields = readProtoFields(bytes)
  } catch (error) {
    if (error instanceof ProtoError) {
      return { status: 'invalid', accountName: '', issuer: '', reason: 'This account record is damaged.' }
    }
    return { status: 'invalid', accountName: '', issuer: '', reason: 'This account record is damaged.' }
  }

  let secretBytes: Uint8Array | null = null
  let name = ''
  let issuer = ''
  let algorithm = 0
  let digits = 0
  let otpType = 0
  let textDamaged = false

  for (const field of fields) {
    if (field.number === 1 && field.wire === 2 && field.bytes) secretBytes = field.bytes
    else if (field.number === 2 && field.wire === 2 && field.bytes) {
      const text = readText(field.bytes)
      if (text === null) textDamaged = true
      else name = text
    } else if (field.number === 3 && field.wire === 2 && field.bytes) {
      const text = readText(field.bytes)
      if (text === null) textDamaged = true
      else issuer = text
    } else if (field.number === 4 && field.wire === 0) algorithm = varintToNumber(field.varint)
    else if (field.number === 5 && field.wire === 0) digits = varintToNumber(field.varint)
    else if (field.number === 6 && field.wire === 0) otpType = varintToNumber(field.varint)
  }

  const identity = accountIdentity(name, issuer)
  if (textDamaged) {
    return { status: 'invalid', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account record is damaged.' }
  }
  if (otpType === 1) {
    return { status: 'unsupported', accountName: identity.accountName, issuer: identity.issuer, reason: 'HOTP accounts cannot be imported.' }
  }
  if (otpType !== 0 && otpType !== 2) {
    return { status: 'unsupported', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account type cannot be imported.' }
  }
  if (!identity.accountName) {
    return { status: 'invalid', accountName: '', issuer: identity.issuer, reason: 'This account is missing a name.' }
  }
  if (!identity.issuer) {
    return { status: 'invalid', accountName: identity.accountName, issuer: '', reason: 'This account is missing an issuer.' }
  }
  if (identity.accountName.length > 200) {
    return { status: 'invalid', accountName: '', issuer: identity.issuer, reason: 'Use a name of 200 characters or less.' }
  }
  if (identity.issuer.length > 200) {
    return { status: 'invalid', accountName: identity.accountName, issuer: '', reason: 'Use an issuer of 200 characters or less.' }
  }

  const mappedAlgorithm = mapAlgorithm(algorithm)
  if (!mappedAlgorithm) {
    return { status: 'unsupported', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account uses an unsupported algorithm.' }
  }
  const mappedDigits = mapDigits(digits)
  if (!mappedDigits) {
    return { status: 'unsupported', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account uses an unsupported number of digits.' }
  }
  if (!secretBytes || secretBytes.length === 0) {
    return { status: 'invalid', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account is missing a secret key.' }
  }

  const secret = encodeBase32(secretBytes)
  const secretProblem = validateSecret(secret, true)
  if (secretProblem) {
    return { status: 'invalid', accountName: identity.accountName, issuer: identity.issuer, reason: 'This account has an unusable secret key.' }
  }

  return {
    status: 'ready',
    accountName: identity.accountName,
    issuer: identity.issuer,
    username: '',
    secret,
    algorithm: mappedAlgorithm,
    digits: mappedDigits,
    period: 30,
  }
}

function accountIdentity(name: string, issuer: string): { accountName: string; issuer: string } {
  const trimmedName = name.trim()
  const trimmedIssuer = issuer.trim()
  if (trimmedIssuer || !trimmedName.includes(':')) {
    return { accountName: trimmedName, issuer: trimmedIssuer }
  }
  const splitAt = trimmedName.indexOf(':')
  return {
    issuer: trimmedName.slice(0, splitAt).trim(),
    accountName: trimmedName.slice(splitAt + 1).trim(),
  }
}

function mapAlgorithm(value: number): TotpAlgorithm | null {
  if (value === 0 || value === 1) return 'SHA1'
  if (value === 2) return 'SHA256'
  if (value === 3) return 'SHA512'
  return null
}

function mapDigits(value: number): TotpDigits | null {
  if (value === 0 || value === 1) return 6
  if (value === 2) return 8
  return null
}

function readText(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

export function encodeBase32(bytes: Uint8Array): string {
  let buffer = 0
  let bits = 0
  let encoded = ''
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      encoded += BASE32[(buffer >> bits) & 31]
    }
  }
  if (bits > 0) encoded += BASE32[(buffer << (5 - bits)) & 31]
  return encoded
}

function readDataParameter(search: string): string {
  const query = search.startsWith('?') ? search.slice(1) : search
  if (!query) return ''
  try {
    for (const part of query.split('&')) {
      const splitAt = part.indexOf('=')
      if (splitAt < 0) continue
      const key = decodeURIComponent(part.slice(0, splitAt))
      if (key !== 'data') continue
      return decodeURIComponent(part.slice(splitAt + 1).replace(/\+/g, '%2B'))
    }
  } catch {
    throw new MigrationParseError('This migration code is damaged.')
  }
  return ''
}

function decodeMigrationData(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new MigrationParseError('This migration code is damaged.')
  }
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4))
  let binary: string
  try {
    binary = atob(normalized + padding)
  } catch {
    throw new MigrationParseError('This migration code is damaged.')
  }
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}
