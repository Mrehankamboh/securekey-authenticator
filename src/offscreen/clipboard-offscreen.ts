import { clearClipboard, isClipboardDelay } from '@/services/clipboard.client'

/**
 * Hidden page that clears a copied code after the delay chosen in Settings.
 * Only the service worker talks to it. It never receives the code itself.
 */
let timer = 0

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (!fromServiceWorker(sender)) return false
  if (typeof message !== 'object' || message === null) return false
  const request = message as Record<string, unknown>
  if (request.type !== 'SECUREKEY_OFFSCREEN_CLEAR' || !isClipboardDelay(request.seconds)) return false
  const id = typeof request.id === 'number' ? request.id : 0
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    clearClipboard(document)
    void chrome.runtime.sendMessage({ type: 'SECUREKEY_OFFSCREEN_DONE', id }).catch(() => undefined)
  }, request.seconds * 1000)
  sendResponse({ ok: true })
  return false
})

function fromServiceWorker(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && !sender.tab && (sender.url ?? '').startsWith(chrome.runtime.getURL(''))
}
