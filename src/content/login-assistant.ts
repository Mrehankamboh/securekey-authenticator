import { detectOtp, fillOtp } from '@/content/otp-dom'

const INSTALLED = '__securekeyLoginAssistant'

if (window === window.top && !Reflect.get(globalThis, INSTALLED)) {
  Reflect.set(globalThis, INSTALLED, true)
  install()
}

function install() {
  let last = ''
  const report = () => {
    const detection = detectOtp(document)
    const next = JSON.stringify(detection)
    if (next === last) return
    last = next
    void chrome.runtime.sendMessage({
      type: 'SECUREKEY_FORM',
      found: detection.layout !== 'none',
      layout: detection.layout,
      fieldCount: detection.fieldCount,
    }).catch(() => undefined)
  }

  report()
  let pending = 0
  const observer = new MutationObserver(() => {
    window.clearTimeout(pending)
    pending = window.setTimeout(report, 150)
  })
  observer.observe(document.documentElement, { childList: true, subtree: true })

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !isRecord(message)) return false
    if (message.type === 'SECUREKEY_INSPECT') {
      sendResponse(safeInspect())
      return true
    }
    if (
      message.type !== 'SECUREKEY_FILL' ||
      typeof message.code !== 'string' ||
      !/^\d{6,8}$/.test(message.code) ||
      typeof message.host !== 'string'
    ) {
      return false
    }
    if (!pageMatches(message.host)) {
      sendResponse({ ok: false, reason: 'This site does not match the account.' })
      return true
    }
    try {
      sendResponse(fillOtp(document, message.code))
    } catch {
      sendResponse({ ok: false, reason: 'The verification form could not be filled.' })
    }
    return true
  })
}

function safeInspect() {
  try {
    const detection = detectOtp(document)
    return {
      found: detection.layout !== 'none',
      layout: detection.layout,
      fieldCount: detection.fieldCount,
    }
  } catch {
    return { found: false, layout: 'none' as const, fieldCount: 0 }
  }
}

/**
 * The service worker checked this tab's address before sending the code.
 * Check again here: if the page moved to another site in between, it gets nothing.
 * Kept inline so this classic script does not import a shared chunk.
 */
function pageMatches(host: string): boolean {
  if (host.length === 0 || host.length > 253 || host !== host.toLowerCase()) return false
  const here = location.hostname.toLowerCase()
  if (here !== host) return false
  if (location.protocol === 'https:') return true
  return location.protocol === 'http:' && (here === 'localhost' || here === '127.0.0.1' || here === '[::1]')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
