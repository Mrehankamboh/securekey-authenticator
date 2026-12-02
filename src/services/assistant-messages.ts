import { normalizeHostname } from '@/services/site-match'
import type { HostRule } from '@/services/site-match'
import type { OtpLayout } from '@/services/otp-detect'

export interface InspectResult {
  found: boolean
  layout: OtpLayout
  fieldCount: number
}

export interface FillRequest {
  type: 'SECUREKEY_FILL_REQUEST'
  tabId: number
  code: string
  hosts: HostRule[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isInspectResult(value: unknown): value is InspectResult {
  if (!isRecord(value)) return false
  const layout = value.layout
  return (
    typeof value.found === 'boolean' &&
    (layout === 'single' || layout === 'split' || layout === 'none') &&
    typeof value.fieldCount === 'number' &&
    value.fieldCount >= 0 &&
    value.fieldCount <= 8
  )
}

export function isFillRequest(value: unknown): value is FillRequest {
  if (!isRecord(value) || value.type !== 'SECUREKEY_FILL_REQUEST') return false
  if (typeof value.tabId !== 'number' || !Number.isInteger(value.tabId) || value.tabId < 0) return false
  if (typeof value.code !== 'string' || !/^\d{6,8}$/.test(value.code)) return false
  if (!Array.isArray(value.hosts) || value.hosts.length === 0 || value.hosts.length > 8) return false
  return value.hosts.every(isHostRule)
}

const FILL_REASONS = new Set([
  'The code does not fit this form.',
  'No verification field was found.',
  'The verification form could not be filled.',
  'Open the verification page first.',
  'This site does not match the account.',
  'The code could not be filled.',
  'SecureKey fills codes only on secure (https) pages.',
])

const PAGE_DETAILS = new Set([
  '',
  'Open the verification page, then try again.',
  'This page cannot be inspected.',
  'The verification form could not be read.',
  'The login assistant runs in the Chrome extension popup.',
  'SecureKey fills codes only on secure (https) pages.',
])

export function publicFillReason(value: unknown): string {
  return typeof value === 'string' && FILL_REASONS.has(value) ? value : 'The code could not be filled.'
}

export function publicPageDetail(value: unknown): string {
  if (value == null || value === '') return ''
  return typeof value === 'string' && PAGE_DETAILS.has(value) ? value : 'This page cannot be inspected.'
}

export function isFillCode(value: unknown): value is { type: 'SECUREKEY_FILL'; code: string } {
  return isRecord(value) && value.type === 'SECUREKEY_FILL' && typeof value.code === 'string' && /^\d{6,8}$/.test(value.code)
}

function isHostRule(value: unknown): value is HostRule {
  if (!isRecord(value) || typeof value.host !== 'string' || typeof value.includeSubdomains !== 'boolean') return false
  return normalizeHostname(value.host) === value.host
}
