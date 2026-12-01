import { isFillRequest, isInspectResult, publicFillReason } from '@/services/assistant-messages'
import { hostMatches } from '@/services/site-match'

const SCRIPT_ID = 'securekey-page-assistant'
const SCRIPT_FILE = 'content/login-assistant.js'
const OPTIONAL_ORIGINS = ['https://*/*', 'http://*/*']

chrome.runtime.onInstalled.addListener(() => {
  void syncContentScript()
})

chrome.runtime.onStartup.addListener(() => {
  void syncContentScript()
})

chrome.permissions.onAdded.addListener(() => {
  void syncContentScript()
})

chrome.permissions.onRemoved.addListener(() => {
  void syncContentScript()
})

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (!isRecord(message)) return false
  if (message.type === 'PING') {
    sendResponse({ ok: true })
    return false
  }
  if (!fromExtensionPage(sender)) return false

  if (message.type === 'SECUREKEY_STATUS') {
    void inspectActiveTab().then(sendResponse)
    return true
  }
  if (message.type === 'SECUREKEY_FILL_REQUEST' && isFillRequest(message)) {
    void fillApprovedCode(message).then(sendResponse)
    return true
  }
  if (message.type === 'SECUREKEY_WATCH') {
    void syncContentScript().then(() => sendResponse({ ok: true }))
    return true
  }
  return false
})

async function inspectActiveTab() {
  const tab = await activeTab()
  if (!tab?.id || !tab.url) return blocked('Open the verification page, then try again.')
  const hostname = httpHostname(tab.url)
  if (!hostname) return blocked('This page cannot be inspected.')

  const ready = await ensureAssistant(tab.id)
  if (!ready) return blocked('This page cannot be inspected.', hostname)
  try {
    const result: unknown = await chrome.tabs.sendMessage(tab.id, { type: 'SECUREKEY_INSPECT' })
    if (!isInspectResult(result)) return blocked('The verification form could not be read.', hostname)
    return { state: 'ready' as const, hostname, tabId: tab.id, ...result }
  } catch {
    return blocked('The verification form could not be read.', hostname)
  }
}

async function fillApprovedCode(request: { tabId: number; code: string; hosts: { host: string; includeSubdomains: boolean }[] }) {
  let tab: chrome.tabs.Tab
  try {
    tab = await chrome.tabs.get(request.tabId)
  } catch {
    return { ok: false, reason: 'Open the verification page first.' }
  }
  if (!tab.active || !tab.id || !tab.url) return { ok: false, reason: 'Open the verification page first.' }
  const hostname = httpHostname(tab.url)
  if (!hostname || !request.hosts.some((rule) => hostMatches(hostname, rule))) {
    return { ok: false, reason: 'This site does not match the account.' }
  }
  try {
    const result: unknown = await chrome.tabs.sendMessage(tab.id, { type: 'SECUREKEY_FILL', code: request.code })
    if (isRecord(result) && result.ok === true) return { ok: true }
    return { ok: false, reason: publicFillReason(isRecord(result) ? result.reason : undefined) }
  } catch {
    return { ok: false, reason: 'The verification form could not be filled.' }
  }
}

async function ensureAssistant(tabId: number): Promise<boolean> {
  try {
    const result: unknown = await chrome.tabs.sendMessage(tabId, { type: 'SECUREKEY_INSPECT' })
    if (isInspectResult(result)) return true
  } catch {
    // The assistant is injected below for this user-opened tab.
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: [SCRIPT_FILE] })
    return true
  } catch {
    return false
  }
}

async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

let refreshing: Promise<void> | null = null

function syncContentScript(): Promise<void> {
  refreshing ??= refreshAssistant()
    .catch(() => undefined)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

async function refreshAssistant() {
  const existing = await chrome.scripting.getRegisteredContentScripts()
  const ids = existing
    .filter((script) => script.id === SCRIPT_ID || (script.js ?? []).some((file) => file.includes('login-assistant')))
    .map((script) => script.id)
  if (ids.length > 0) await chrome.scripting.unregisterContentScripts({ ids })
  const granted = await chrome.permissions.contains({ origins: OPTIONAL_ORIGINS })
  if (!granted) return
  await chrome.scripting.registerContentScripts([
    {
      id: SCRIPT_ID,
      js: [SCRIPT_FILE],
      matches: OPTIONAL_ORIGINS,
      runAt: 'document_idle',
      persistAcrossSessions: false,
    },
  ])
}

void syncContentScript()

function httpHostname(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.hostname.toLowerCase()
  } catch {
    return null
  }
}

function blocked(detail: string, hostname = '') {
  return { state: 'page-blocked' as const, hostname, tabId: null, found: false, layout: 'none' as const, fieldCount: 0, detail }
}

function fromExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  const url = sender.url ?? ''
  return sender.id === chrome.runtime.id && url.startsWith(chrome.runtime.getURL(''))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
