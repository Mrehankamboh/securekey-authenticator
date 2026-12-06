import { isFillRequest, isInspectResult, publicFillReason } from '@/services/assistant-messages'
import { CLIPBOARD_CLEAR_MESSAGE, isClipboardDelay } from '@/services/clipboard.client'
import { fillableHostname, INSECURE_PAGE, pageHostname } from '@/services/page-url'
import { hostMatches } from '@/services/site-match'

const SCRIPT_ID = 'securekey-page-assistant'
const SCRIPT_FILE = 'content/login-assistant.js'
const OPTIONAL_ORIGINS = ['https://*/*', 'http://*/*']
const OFFSCREEN_PAGE = 'offscreen.html'
const TOP_FRAME = { frameId: 0 }
const POPUP_FRAME_ID = 'securekey-popup-frame'
// Kept equal to OWN_WINDOW_MESSAGE in src/utils/popup-frame.ts (the worker imports no shared chunks).
const OWN_WINDOW_MESSAGE = 'POPUP_TO_WINDOW'
const popupOpens = new Map<number, { nonce: string; expires: number }>()

chrome.action.onClicked.addListener((tab) => {
  void openRoundedPopup(tab)
})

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

  if (message.type === 'POPUP_CLAIM') {
    sendResponse({ ok: claimPopup(sender.tab?.id, message.nonce) })
    return false
  }
  if (message.type === OWN_WINDOW_MESSAGE) {
    sendResponse({ ok: true })
    void moveToOwnWindow(sender.tab?.id)
    return false
  }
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
  if (message.type === CLIPBOARD_CLEAR_MESSAGE) {
    void queueClipboardClear(message.seconds).then(sendResponse)
    return true
  }
  if (message.type === 'SECUREKEY_OFFSCREEN_DONE') {
    // 0 means this worker restarted while the page waited and nothing newer was queued.
    if (message.id === clearGeneration || clearGeneration === 0) void chrome.offscreen.closeDocument().catch(() => undefined)
    return false
  }
  return false
})

async function inspectActiveTab() {
  const tab = await activeTab()
  if (!tab?.id || !tab.url) return blocked('Open the verification page, then try again.')
  const hostname = pageHostname(tab.url)
  if (!hostname) return blocked('This page cannot be inspected.')
  if (!fillableHostname(tab.url)) return blocked(INSECURE_PAGE, hostname)

  const ready = await ensureAssistant(tab.id)
  if (!ready) return blocked('This page cannot be inspected.', hostname)
  try {
    const result: unknown = await chrome.tabs.sendMessage(tab.id, { type: 'SECUREKEY_INSPECT' }, TOP_FRAME)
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
  if (!pageHostname(tab.url)) return { ok: false, reason: 'This site does not match the account.' }
  const hostname = fillableHostname(tab.url)
  if (!hostname) return { ok: false, reason: INSECURE_PAGE }
  if (!request.hosts.some((rule) => hostMatches(hostname, rule))) {
    return { ok: false, reason: 'This site does not match the account.' }
  }
  try {
    // The page checks its own address again, so a navigation after this check gets no code.
    const result: unknown = await chrome.tabs.sendMessage(
      tab.id,
      { type: 'SECUREKEY_FILL', code: request.code, host: hostname },
      TOP_FRAME,
    )
    if (isRecord(result) && result.ok === true) return { ok: true }
    return { ok: false, reason: publicFillReason(isRecord(result) ? result.reason : undefined) }
  } catch {
    return { ok: false, reason: 'The verification form could not be filled.' }
  }
}

async function ensureAssistant(tabId: number): Promise<boolean> {
  try {
    const result: unknown = await chrome.tabs.sendMessage(tabId, { type: 'SECUREKEY_INSPECT' }, TOP_FRAME)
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

const POPUP_OPEN_MS = 15_000

async function openRoundedPopup(tab: chrome.tabs.Tab) {
  const url = tab.url ?? ''
  const injectable = tab.id !== undefined && (url.startsWith('https://') || url.startsWith('http://'))
  if (!injectable || tab.id === undefined) {
    await openPopupWindow()
    return
  }
  const nonce = randomNonce()
  popupOpens.set(tab.id, { nonce, expires: Date.now() + POPUP_OPEN_MS })
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [0] },
      func: togglePopupFrame,
      args: [POPUP_FRAME_ID, `${chrome.runtime.getURL('popup.html')}?open=${nonce}`, await runId(), await popupBase()],
    })
  } catch {
    popupOpens.delete(tab.id)
    await openPopupWindow()
  }
}

// Changes each time SecureKey is reloaded or updated (session storage is cleared then),
// but not when Chrome merely restarts this worker after it was idle.
const RUN_KEY = 'securekey.run.v1'

async function runId(): Promise<string> {
  try {
    const stored: unknown = (await chrome.storage.session.get(RUN_KEY))[RUN_KEY]
    if (typeof stored === 'string' && stored) return stored
    const fresh = randomNonce()
    await chrome.storage.session.set({ [RUN_KEY]: fresh })
    return fresh
  } catch {
    return ''
  }
}

// The frame shows this colour for the moment before the popup paints, so it must match the theme.
const SETTINGS_STORAGE_KEY = 'securekey.settings.v1'

async function popupBase(): Promise<string> {
  try {
    const stored: unknown = (await chrome.storage.local.get(SETTINGS_STORAGE_KEY))[SETTINGS_STORAGE_KEY]
    return isRecord(stored) && stored.theme === 'light' ? '#dfdfe4' : '#111113'
  } catch {
    return '#111113'
  }
}

function togglePopupFrame(frameId: string, popupUrl: string, run: string, base: string) {
  const existing = document.getElementById(frameId)
  if (existing) {
    if (existing.dataset.run === run) {
      existing.dispatchEvent(new Event('securekey-close'))
      return
    }
    // Left over from before SecureKey was reloaded or updated: that popup no longer
    // works, so replace it now instead of making the user click twice.
    existing.remove()
  }
  const frame = document.createElement('iframe')
  frame.id = frameId
  frame.dataset.run = run
  frame.title = 'SecureKey'
  // Fingerprint unlock runs WebAuthn inside this frame. Chrome allows that in a
  // frame only when the frame is given these two features before it loads.
  frame.allow = 'publickey-credentials-get; publickey-credentials-create'
  frame.src = popupUrl
  frame.style.cssText = [
    'position:fixed',
    'top:12px',
    'right:12px',
    'width:400px',
    'height:560px',
    'max-height:calc(100vh - 24px)',
    'border:0',
    'border-radius:24px',
    'overflow:hidden',
    'z-index:2147483647',
    `background:${base}`,
    'box-shadow:0 24px 80px rgba(0,0,0,.45)',
    'transform-origin:top right',
  ]
    .map((rule) => `${rule}!important`)
    .join(';')
  // The frame itself appears at once: Chrome only lets clicks in after it has been
  // fully visible for a moment, so fading it in would make the first click wait.
  // The popup animates its own content instead. Closing fades out.
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let closing = false
  const close = () => {
    if (closing) return
    closing = true
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('pointerdown', onPointer, true)
    frame.removeEventListener('securekey-close', close)
    if (reduce) {
      frame.remove()
      return
    }
    frame
      .animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-4px) scale(0.97)' },
        ],
        { duration: 140, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
      )
      .finished.catch(() => undefined)
      .finally(() => frame.remove())
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close()
  }
  const onPointer = (event: Event) => {
    if (event.target !== frame) close()
  }
  frame.addEventListener('securekey-close', close)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onPointer, true)
  ;(document.documentElement ?? document.body).append(frame)
}

function claimPopup(tabId: number | undefined, nonce: unknown) {
  if (tabId === undefined || typeof nonce !== 'string') return false
  const open = popupOpens.get(tabId)
  popupOpens.delete(tabId)
  return open !== undefined && open.nonce === nonce && Date.now() <= open.expires
}

function randomNonce() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function moveToOwnWindow(tabId: number | undefined) {
  if (tabId !== undefined) {
    await chrome.scripting
      .executeScript({ target: { tabId, frameIds: [0] }, func: closePopupFrame, args: [POPUP_FRAME_ID] })
      .catch(() => undefined)
  }
  await openPopupWindow()
}

function closePopupFrame(frameId: string) {
  document.getElementById(frameId)?.dispatchEvent(new Event('securekey-close'))
}

async function openPopupWindow() {
  const url = chrome.runtime.getURL('popup.html')
  try {
    await chrome.windows.create({ url, type: 'popup', width: 420, height: 600, focused: true })
  } catch {
    await chrome.tabs.create({ url })
  }
}

void syncContentScript()

let clearGeneration = 0
let creatingOffscreen: Promise<void> | null = null

async function queueClipboardClear(seconds: unknown): Promise<{ ok: boolean }> {
  if (!isClipboardDelay(seconds)) return { ok: false }
  try {
    if (!(await chrome.permissions.contains({ permissions: ['clipboardWrite'] }))) return { ok: false }
    clearGeneration += 1
    const id = clearGeneration
    await ensureOffscreen()
    const reply: unknown = await chrome.runtime.sendMessage({ type: 'SECUREKEY_OFFSCREEN_CLEAR', seconds, id })
    return { ok: isRecord(reply) && reply.ok === true }
  } catch {
    return { ok: false }
  }
}

async function ensureOffscreen(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PAGE)],
  })
  if (contexts.length > 0) return
  creatingOffscreen ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PAGE,
      reasons: ['CLIPBOARD' as chrome.offscreen.Reason],
      justification: 'Clear a copied verification code after the delay chosen in Settings.',
    })
    .finally(() => {
      creatingOffscreen = null
    })
  await creatingOffscreen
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
