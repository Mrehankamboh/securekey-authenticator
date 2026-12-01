import { detectOtp, fillOtp } from '@/content/otp-dom'

const INSTALLED = '__securekeyLoginAssistant'

if (!Reflect.get(globalThis, INSTALLED)) {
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

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isRecord(message)) return false
    if (message.type === 'SECUREKEY_INSPECT') {
      sendResponse(safeInspect())
      return true
    }
    if (message.type !== 'SECUREKEY_FILL' || typeof message.code !== 'string' || !/^\d{6,8}$/.test(message.code)) {
      return false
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
