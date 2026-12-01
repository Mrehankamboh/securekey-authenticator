import { isFillRequest, isInspectResult, publicFillReason, publicPageDetail } from '@/services/assistant-messages'
import { normalizeHostname, rulesForAccount } from '@/services/site-match'
import { totpService } from '@/services/totp.service'
import type { AccountRecord } from '@/types/account'
import type { OtpLayout } from '@/services/otp-detect'

export interface AssistantStatus {
  state: 'unsupported' | 'checking' | 'ready' | 'page-blocked'
  hostname: string
  tabId: number | null
  found: boolean
  layout: OtpLayout
  fieldCount: number
  detail: string
}

export const EMPTY_STATUS: AssistantStatus = {
  state: 'checking',
  hostname: '',
  tabId: null,
  found: false,
  layout: 'none',
  fieldCount: 0,
  detail: '',
}

export function fillPayload(tabId: number, code: string, account: AccountRecord) {
  return {
    type: 'SECUREKEY_FILL_REQUEST' as const,
    tabId,
    code,
    hosts: rulesForAccount(account),
  }
}

export async function readAssistantStatus(): Promise<AssistantStatus> {
  if (!globalThis.chrome?.runtime?.sendMessage) {
    return { ...EMPTY_STATUS, state: 'unsupported', detail: 'The login assistant runs in the Chrome extension popup.' }
  }
  try {
    const response: unknown = await chrome.runtime.sendMessage({ type: 'SECUREKEY_STATUS' })
    return statusFrom(response)
  } catch {
    return { ...EMPTY_STATUS, state: 'page-blocked', detail: 'This page cannot be inspected.' }
  }
}

export async function fillApprovedAccount(tabId: number, account: AccountRecord): Promise<{ ok: true } | { ok: false; reason: string }> {
  const code = totpService.generate({
    secret: account.secret,
    algorithm: account.algorithm,
    digits: account.digits,
    period: account.period,
    timestamp: Date.now(),
  })
  const payload = fillPayload(tabId, code, account)
  if (!isFillRequest(payload)) return { ok: false, reason: 'This site does not match the account.' }
  const response: unknown = await chrome.runtime.sendMessage(payload)
  if (isRecord(response) && response.ok === true) return { ok: true }
  return { ok: false, reason: publicFillReason(isRecord(response) ? response.reason : undefined) }
}

export async function allowSiteAccess(): Promise<boolean> {
  const granted = await chrome.permissions.request({ origins: ['https://*/*', 'http://*/*'] })
  if (!granted) return false
  await chrome.runtime.sendMessage({ type: 'SECUREKEY_WATCH' })
  return true
}

export function formUpdate(value: unknown): Pick<AssistantStatus, 'found' | 'layout' | 'fieldCount'> | null {
  if (!isInspectResult(value)) return null
  return value
}

function statusFrom(value: unknown): AssistantStatus {
  if (!isRecord(value) || (value.state !== 'ready' && value.state !== 'page-blocked')) {
    return { ...EMPTY_STATUS, state: 'page-blocked', detail: 'This page cannot be inspected.' }
  }
  const layout = value.layout === 'single' || value.layout === 'split' || value.layout === 'none' ? value.layout : 'none'
  return {
    state: value.state,
    hostname: typeof value.hostname === 'string' ? (normalizeHostname(value.hostname) ?? '') : '',
    tabId: typeof value.tabId === 'number' ? value.tabId : null,
    found: value.found === true,
    layout,
    fieldCount: typeof value.fieldCount === 'number' && value.fieldCount >= 0 && value.fieldCount <= 8 ? value.fieldCount : 0,
    detail: publicPageDetail(value.detail),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
